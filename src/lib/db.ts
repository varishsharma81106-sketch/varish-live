import mysql, {
  type Pool,
  type PoolConnection,
  type ResultSetHeader,
  type RowDataPacket,
} from "mysql2/promise";
import type { FeedPhoto } from "./feedValidation.ts";
import { invalidateServerCache, withServerCache } from "./serverCache.ts";
import { isRadarExpired } from "./tracker.ts";

/**
 * Public feed reads are cached very briefly per server instance to cut
 * traffic. Owner writes (post/edit/delete) invalidate the cache right away,
 * and only successful reads are ever stored — owner-only reads such as
 * `getFeedPostById` and every mutation bypass this cache completely.
 */
const PUBLIC_READ_TTL_MS = 15_000;
const PUBLIC_READ_PREFIX = "feed:";

export type { FeedPhoto };

export interface FeedPost {
  id: number;
  content: string;
  photos: FeedPhoto[];
  createdAt: string;
  updatedAt: string;
}

export interface FeedPageData {
  items: FeedPost[];
  total: number;
  hasMore: boolean;
}

export interface DeletedFeedPost {
  pathnames: string[];
}

export interface UpdatedFeedPost {
  post: FeedPost;
  removedPathnames: string[];
}

export interface LinkedInPostItem {
  id: number;
  embedUrl: string;
  caption: string;
  createdAt: string;
}

export interface DbQueryResult<T> {
  configured: boolean;
  data: T;
  error: string | null;
}

declare global {
  var __tidbPool: Pool | undefined;
  var __tidbSchemaPromise: Promise<void> | undefined;
  var __tidbPoolKey: string | undefined;
  var __tidbSchemaVersion: number | undefined;
}

/**
 * Bump whenever the schema changes. A schema promise cached by older code
 * must never skip newly added tables: on a version mismatch the (idempotent)
 * CREATE TABLE IF NOT EXISTS statements run again, so e.g. radar_checkins
 * gets created even on a dev server that never restarted.
 *
 * v1: feed_posts, feed_post_photos, linkedin_posts
 * v2: + radar_checkins
 */
const SCHEMA_VERSION = 2;

export function isDbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

function createPoolFromUrl(databaseUrl: string): Pool {
  const parsed = new URL(databaseUrl);
  const sslParam = parsed.searchParams.get("ssl");
  const disableSsl = sslParam === "false" || sslParam === "0";

  return mysql.createPool({
    host: parsed.hostname,
    port: Number(parsed.port || 4000),
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: parsed.pathname.replace(/^\//, "") || "test",
    waitForConnections: true,
    connectionLimit: 5,
    maxIdle: 5,
    idleTimeout: 60000,
    enableKeepAlive: true,
    ssl: disableSsl
      ? undefined
      : {
          minVersion: "TLSv1.2",
          rejectUnauthorized: true,
        },
  });
}

function getPool(): Pool {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error("DATABASE_URL is not configured.");
  }

  if (!globalThis.__tidbPool || globalThis.__tidbPoolKey !== url) {
    globalThis.__tidbPool = createPoolFromUrl(url);
    globalThis.__tidbPoolKey = url;
    globalThis.__tidbSchemaPromise = undefined;
    globalThis.__tidbSchemaVersion = undefined;
  }

  return globalThis.__tidbPool;
}

async function ensureSchema(): Promise<Pool> {
  const pool = getPool();

  if (
    !globalThis.__tidbSchemaPromise ||
    globalThis.__tidbSchemaVersion !== SCHEMA_VERSION
  ) {
    globalThis.__tidbSchemaVersion = SCHEMA_VERSION;
    globalThis.__tidbSchemaPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS feed_posts (
          id BIGINT AUTO_INCREMENT PRIMARY KEY,
          content VARCHAR(500) NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        )
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS feed_post_photos (
          id BIGINT AUTO_INCREMENT PRIMARY KEY,
          post_id BIGINT NOT NULL,
          url VARCHAR(1024) NOT NULL,
          pathname VARCHAR(512) NOT NULL,
          width INT NOT NULL,
          height INT NOT NULL,
          sort_order INT NOT NULL DEFAULT 0,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_feed_post_photos_post (post_id, sort_order),
          INDEX idx_feed_post_photos_pathname (pathname)
        )
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS linkedin_posts (
          id BIGINT AUTO_INCREMENT PRIMARY KEY,
          embed_url VARCHAR(512) NOT NULL,
          caption VARCHAR(240) NOT NULL DEFAULT '',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS radar_checkins (
          id BIGINT AUTO_INCREMENT PRIMARY KEY,
          area_name VARCHAR(80) NOT NULL,
          lat DOUBLE NOT NULL,
          lng DOUBLE NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_radar_checkins_created (created_at)
        )
      `);
    })().catch((err) => {
      globalThis.__tidbSchemaPromise = undefined;
      globalThis.__tidbSchemaVersion = undefined;
      throw err;
    });
  }

  await globalThis.__tidbSchemaPromise;
  return pool;
}

function toIsoString(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "string") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
  }
  return new Date().toISOString();
}

interface FeedRow extends RowDataPacket {
  id: number;
  content: string;
  created_at: Date | string;
  updated_at: Date | string;
}

interface FeedPhotoRow extends RowDataPacket {
  post_id?: number;
  url: string;
  pathname: string;
  width: number;
  height: number;
}

interface CountRow extends RowDataPacket {
  total: number;
}

interface LinkedInRow extends RowDataPacket {
  id: number;
  embed_url: string;
  caption: string;
  created_at: Date | string;
}

function mapPhotoRow(row: FeedPhotoRow): FeedPhoto {
  return {
    url: row.url,
    pathname: row.pathname,
    width: Number(row.width),
    height: Number(row.height),
  };
}

function mapFeedRow(row: FeedRow, photos: FeedPhoto[] = []): FeedPost {
  return {
    id: Number(row.id),
    content: row.content ?? "",
    photos,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
}

async function insertFeedPhotoRows(
  connection: PoolConnection,
  postId: number,
  photos: FeedPhoto[]
): Promise<void> {
  if (photos.length === 0) {
    return;
  }
  const values = photos.map((photo, index) => [
    postId,
    photo.url,
    photo.pathname,
    photo.width,
    photo.height,
    index,
  ]);
  await connection.query(
    `INSERT INTO feed_post_photos
      (post_id, url, pathname, width, height, sort_order)
     VALUES ?`,
    [values]
  );
}

async function getPhotosForPostIds(
  pool: Pool,
  postIds: number[]
): Promise<Map<number, FeedPhoto[]>> {
  const photosByPost = new Map<number, FeedPhoto[]>();
  if (postIds.length === 0) {
    return photosByPost;
  }

  const [photoRows] = await pool.query<FeedPhotoRow[]>(
    `SELECT post_id, url, pathname, width, height
     FROM feed_post_photos
     WHERE post_id IN (?)
     ORDER BY post_id ASC, sort_order ASC, id ASC`,
    [postIds]
  );

  for (const row of photoRows) {
    const postId = Number(row.post_id);
    const list = photosByPost.get(postId) ?? [];
    list.push(mapPhotoRow(row));
    photosByPost.set(postId, list);
  }

  return photosByPost;
}

export async function getFeedPosts(
  offset = 0,
  limit = 10
): Promise<DbQueryResult<FeedPageData>> {
  if (!isDbConfigured()) {
    return {
      configured: false,
      data: { items: [], total: 0, hasMore: false },
      error: "TiDB Cloud is not connected yet (DATABASE_URL missing).",
    };
  }

  const safeOffset = Math.max(0, Math.floor(offset));
  const safeLimit = Math.min(50, Math.max(1, Math.floor(limit)));

  return withServerCache(
    `${PUBLIC_READ_PREFIX}posts:${safeOffset}:${safeLimit}`,
    PUBLIC_READ_TTL_MS,
    () => loadFeedPosts(safeOffset, safeLimit),
    (result) => result.configured && !result.error
  );
}

async function loadFeedPosts(
  safeOffset: number,
  safeLimit: number
): Promise<DbQueryResult<FeedPageData>> {
  try {
    const pool = await ensureSchema();
    const [[countRows], [rows]] = await Promise.all([
      pool.query<CountRow[]>("SELECT COUNT(*) AS total FROM feed_posts"),
      pool.query<FeedRow[]>(
        "SELECT id, content, created_at, updated_at FROM feed_posts ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?",
        [safeLimit, safeOffset]
      ),
    ]);

    const photosByPost = await getPhotosForPostIds(
      pool,
      rows.map((row) => Number(row.id))
    );
    const total = Number(countRows[0]?.total ?? 0);
    const items = rows.map((row) =>
      mapFeedRow(row, photosByPost.get(Number(row.id)) ?? [])
    );

    return {
      configured: true,
      data: {
        items,
        total,
        hasMore: safeOffset + items.length < total,
      },
      error: null,
    };
  } catch (err) {
    return {
      configured: true,
      data: { items: [], total: 0, hasMore: false },
      error:
        err instanceof Error ? err.message : "Could not load feed from TiDB.",
    };
  }
}

export async function getFeedPostById(id: number): Promise<FeedPost | null> {
  const pool = await ensureSchema();
  const [rows] = await pool.query<FeedRow[]>(
    "SELECT id, content, created_at, updated_at FROM feed_posts WHERE id = ? LIMIT 1",
    [id]
  );
  if (!rows[0]) {
    return null;
  }

  const photosByPost = await getPhotosForPostIds(pool, [id]);
  return mapFeedRow(rows[0], photosByPost.get(id) ?? []);
}

export async function createFeedPost(
  content: string,
  photos: FeedPhoto[] = []
): Promise<FeedPost> {
  const pool = await ensureSchema();
  const clean = content.trim().slice(0, 500);
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [result] = await connection.query<ResultSetHeader>(
      "INSERT INTO feed_posts (content) VALUES (?)",
      [clean]
    );
    const postId = Number(result.insertId);
    await insertFeedPhotoRows(connection, postId, photos);

    const [rows] = await connection.query<FeedRow[]>(
      "SELECT id, content, created_at, updated_at FROM feed_posts WHERE id = ? LIMIT 1",
      [postId]
    );

    await connection.commit();
    // The owner just posted: public reads must refresh at once.
    invalidateServerCache(PUBLIC_READ_PREFIX);
    return mapFeedRow(rows[0], photos);
  } catch (err) {
    try {
      await connection.rollback();
    } catch {
      // Ignore rollback errors; surface the original failure.
    }
    throw err;
  } finally {
    connection.release();
  }
}

export async function updateFeedPost(
  id: number,
  content: string,
  photos: FeedPhoto[] = []
): Promise<UpdatedFeedPost | null> {
  const pool = await ensureSchema();
  const clean = content.trim().slice(0, 500);
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [existingRows] = await connection.query<FeedRow[]>(
      "SELECT id, content, created_at, updated_at FROM feed_posts WHERE id = ? LIMIT 1 FOR UPDATE",
      [id]
    );
    if (!existingRows[0]) {
      await connection.rollback();
      return null;
    }

    const [existingPhotoRows] = await connection.query<FeedPhotoRow[]>(
      "SELECT pathname FROM feed_post_photos WHERE post_id = ? ORDER BY sort_order ASC, id ASC",
      [id]
    );
    const keptPathnames = new Set(photos.map((photo) => photo.pathname));
    const removedPathnames = existingPhotoRows
      .map((row) => row.pathname)
      .filter((pathname) => !keptPathnames.has(pathname));

    await connection.query(
      "UPDATE feed_posts SET content = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      [clean, id]
    );
    await connection.query("DELETE FROM feed_post_photos WHERE post_id = ?", [
      id,
    ]);
    await insertFeedPhotoRows(connection, id, photos);

    const [updatedRows] = await connection.query<FeedRow[]>(
      "SELECT id, content, created_at, updated_at FROM feed_posts WHERE id = ? LIMIT 1",
      [id]
    );

    await connection.commit();
    // The owner just edited a post: public reads must refresh at once.
    invalidateServerCache(PUBLIC_READ_PREFIX);
    return {
      post: mapFeedRow(updatedRows[0], photos),
      removedPathnames,
    };
  } catch (err) {
    try {
      await connection.rollback();
    } catch {
      // Ignore rollback errors; surface the original failure.
    }
    throw err;
  } finally {
    connection.release();
  }
}

export async function deleteFeedPost(
  id: number
): Promise<DeletedFeedPost | null> {
  const pool = await ensureSchema();
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [existingRows] = await connection.query<FeedRow[]>(
      "SELECT id FROM feed_posts WHERE id = ? LIMIT 1 FOR UPDATE",
      [id]
    );
    if (!existingRows[0]) {
      await connection.rollback();
      return null;
    }

    const [photoRows] = await connection.query<FeedPhotoRow[]>(
      "SELECT pathname FROM feed_post_photos WHERE post_id = ?",
      [id]
    );

    await connection.query("DELETE FROM feed_post_photos WHERE post_id = ?", [
      id,
    ]);
    await connection.query("DELETE FROM feed_posts WHERE id = ?", [id]);

    await connection.commit();
    // The owner just deleted a post: public reads must refresh at once.
    invalidateServerCache(PUBLIC_READ_PREFIX);
    return { pathnames: photoRows.map((row) => row.pathname) };
  } catch (err) {
    try {
      await connection.rollback();
    } catch {
      // Ignore rollback errors; surface the original failure.
    }
    throw err;
  } finally {
    connection.release();
  }
}

export async function isFeedPhotoPathnameInUse(
  pathname: string
): Promise<boolean> {
  const pool = await ensureSchema();
  const [rows] = await pool.query<CountRow[]>(
    "SELECT COUNT(*) AS total FROM feed_post_photos WHERE pathname = ?",
    [pathname]
  );
  return Number(rows[0]?.total ?? 0) > 0;
}

export async function getLinkedInPosts(): Promise<
  DbQueryResult<LinkedInPostItem[]>
> {
  if (!isDbConfigured()) {
    return {
      configured: false,
      data: [],
      error: "TiDB Cloud is not connected yet (DATABASE_URL missing).",
    };
  }

  return withServerCache(
    `${PUBLIC_READ_PREFIX}linkedin`,
    PUBLIC_READ_TTL_MS,
    () => loadLinkedInPosts(),
    (result) => result.configured && !result.error
  );
}

async function loadLinkedInPosts(): Promise<DbQueryResult<LinkedInPostItem[]>> {
  try {
    const pool = await ensureSchema();
    const [rows] = await pool.query<LinkedInRow[]>(
      "SELECT id, embed_url, caption, created_at FROM linkedin_posts ORDER BY created_at DESC, id DESC"
    );

    return {
      configured: true,
      data: rows.map((row) => ({
        id: Number(row.id),
        embedUrl: row.embed_url,
        caption: row.caption ?? "",
        createdAt: toIsoString(row.created_at),
      })),
      error: null,
    };
  } catch (err) {
    return {
      configured: true,
      data: [],
      error:
        err instanceof Error
          ? err.message
          : "Could not load LinkedIn posts from TiDB.",
    };
  }
}

export async function createLinkedInPost(input: {
  embedUrl: string;
  caption: string;
}): Promise<LinkedInPostItem> {
  const pool = await ensureSchema();
  const caption = input.caption.trim().slice(0, 240);

  const [result] = await pool.query<ResultSetHeader>(
    "INSERT INTO linkedin_posts (embed_url, caption) VALUES (?, ?)",
    [input.embedUrl, caption]
  );

  const [rows] = await pool.query<LinkedInRow[]>(
    "SELECT id, embed_url, caption, created_at FROM linkedin_posts WHERE id = ? LIMIT 1",
    [result.insertId]
  );

  // The owner just posted a LinkedIn embed: public reads must refresh at once.
  invalidateServerCache(PUBLIC_READ_PREFIX);

  return {
    id: Number(rows[0].id),
    embedUrl: rows[0].embed_url,
    caption: rows[0].caption ?? "",
    createdAt: toIsoString(rows[0].created_at),
  };
}

export async function deleteLinkedInPost(id: number): Promise<boolean> {
  const pool = await ensureSchema();
  const [result] = await pool.query<ResultSetHeader>(
    "DELETE FROM linkedin_posts WHERE id = ?",
    [id]
  );
  if (result.affectedRows > 0) {
    // The owner just deleted a LinkedIn embed: public reads refresh at once.
    invalidateServerCache(PUBLIC_READ_PREFIX);
  }
  return result.affectedRows > 0;
}

// ---------------------------------------------------------------------------
// VARISH TRACKER (radar check-ins)
//
// Only the latest check-in is kept. Coordinates are ALREADY rounded to
// ~1 km by the API route before they reach here; exact positions are never
// stored. Expired check-ins (>6 h) are deleted on read and the radar goes
// dark. Owner-only writes go through the API route's server-side check.
// ---------------------------------------------------------------------------

export interface RadarCheckin {
  id: number;
  areaName: string;
  /** Latitude, already rounded to 2 decimals (~1 km). */
  lat: number;
  /** Longitude, already rounded to 2 decimals (~1 km). */
  lng: number;
  createdAt: string;
}

interface RadarRow extends RowDataPacket {
  id: number;
  area_name: string;
  lat: number;
  lng: number;
  created_at: Date | string;
}

function mapRadarRow(row: RadarRow): RadarCheckin {
  return {
    id: Number(row.id),
    areaName: row.area_name ?? "",
    lat: Number(row.lat),
    lng: Number(row.lng),
    createdAt: toIsoString(row.created_at),
  };
}

/**
 * Public radar status: the latest check-in, or null when the radar is off
 * (never checked in, or the stored location expired — expiry deletes the
 * row so nothing stale survives).
 */
export async function getRadarStatus(): Promise<
  DbQueryResult<RadarCheckin | null>
> {
  if (!isDbConfigured()) {
    return {
      configured: false,
      data: null,
      error: "TiDB Cloud is not connected yet (DATABASE_URL missing).",
    };
  }

  try {
    const pool = await ensureSchema();
    const [rows] = await pool.query<RadarRow[]>(
      "SELECT id, area_name, lat, lng, created_at FROM radar_checkins ORDER BY created_at DESC, id DESC LIMIT 1"
    );
    const row = rows[0];
    if (!row) {
      return { configured: true, data: null, error: null };
    }

    if (isRadarExpired(new Date(row.created_at).getTime())) {
      // Expired: delete the stored location, radar shows "Off the radar".
      await pool.query("DELETE FROM radar_checkins");
      return { configured: true, data: null, error: null };
    }

    return { configured: true, data: mapRadarRow(row), error: null };
  } catch (err) {
    return {
      configured: true,
      data: null,
      error:
        err instanceof Error
          ? err.message
          : "Could not load radar status from TiDB.",
    };
  }
}

/** Owner-only: stores a new check-in (replacing any previous one). */
export async function createRadarCheckin(input: {
  areaName: string;
  lat: number;
  lng: number;
}): Promise<RadarCheckin> {
  const pool = await ensureSchema();
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    await connection.query("DELETE FROM radar_checkins");
    const [result] = await connection.query<ResultSetHeader>(
      "INSERT INTO radar_checkins (area_name, lat, lng) VALUES (?, ?, ?)",
      [input.areaName, input.lat, input.lng]
    );
    const [rows] = await connection.query<RadarRow[]>(
      "SELECT id, area_name, lat, lng, created_at FROM radar_checkins WHERE id = ? LIMIT 1",
      [result.insertId]
    );
    await connection.commit();
    return mapRadarRow(rows[0]);
  } catch (err) {
    try {
      await connection.rollback();
    } catch {
      // Ignore rollback errors; surface the original failure.
    }
    throw err;
  } finally {
    connection.release();
  }
}

/** Owner-only: clears the stored check-in. */
export async function clearRadarCheckins(): Promise<void> {
  const pool = await ensureSchema();
  await pool.query("DELETE FROM radar_checkins");
}
