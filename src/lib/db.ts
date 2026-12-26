import mysql, { type Pool, type RowDataPacket } from "mysql2/promise";

export interface FeedPost {
  id: number;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface FeedPageData {
  items: FeedPost[];
  total: number;
  hasMore: boolean;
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
}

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
  }

  return globalThis.__tidbPool;
}

async function ensureSchema(): Promise<Pool> {
  const pool = getPool();

  if (!globalThis.__tidbSchemaPromise) {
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
        CREATE TABLE IF NOT EXISTS linkedin_posts (
          id BIGINT AUTO_INCREMENT PRIMARY KEY,
          embed_url VARCHAR(512) NOT NULL,
          caption VARCHAR(240) NOT NULL DEFAULT '',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);
    })().catch((err) => {
      globalThis.__tidbSchemaPromise = undefined;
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

interface CountRow extends RowDataPacket {
  total: number;
}

interface LinkedInRow extends RowDataPacket {
  id: number;
  embed_url: string;
  caption: string;
  created_at: Date | string;
}

function mapFeedRow(row: FeedRow): FeedPost {
  return {
    id: Number(row.id),
    content: row.content,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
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

  try {
    const pool = await ensureSchema();
    const [[countRows], [rows]] = await Promise.all([
      pool.query<CountRow[]>("SELECT COUNT(*) AS total FROM feed_posts"),
      pool.query<FeedRow[]>(
        "SELECT id, content, created_at, updated_at FROM feed_posts ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?",
        [safeLimit, safeOffset]
      ),
    ]);

    const total = Number(countRows[0]?.total ?? 0);
    const items = rows.map(mapFeedRow);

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

export async function createFeedPost(content: string): Promise<FeedPost> {
  const pool = await ensureSchema();
  const clean = content.trim().slice(0, 500);

  const [result] = await pool.query<mysql.ResultSetHeader>(
    "INSERT INTO feed_posts (content) VALUES (?)",
    [clean]
  );

  const [rows] = await pool.query<FeedRow[]>(
    "SELECT id, content, created_at, updated_at FROM feed_posts WHERE id = ? LIMIT 1",
    [result.insertId]
  );

  return mapFeedRow(rows[0]);
}

export async function updateFeedPost(
  id: number,
  content: string
): Promise<FeedPost | null> {
  const pool = await ensureSchema();
  const clean = content.trim().slice(0, 500);

  const [result] = await pool.query<mysql.ResultSetHeader>(
    "UPDATE feed_posts SET content = ? WHERE id = ?",
    [clean, id]
  );

  if (result.affectedRows === 0) {
    return null;
  }

  const [rows] = await pool.query<FeedRow[]>(
    "SELECT id, content, created_at, updated_at FROM feed_posts WHERE id = ? LIMIT 1",
    [id]
  );

  return rows[0] ? mapFeedRow(rows[0]) : null;
}

export async function deleteFeedPost(id: number): Promise<boolean> {
  const pool = await ensureSchema();
  const [result] = await pool.query<mysql.ResultSetHeader>(
    "DELETE FROM feed_posts WHERE id = ?",
    [id]
  );
  return result.affectedRows > 0;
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

  const [result] = await pool.query<mysql.ResultSetHeader>(
    "INSERT INTO linkedin_posts (embed_url, caption) VALUES (?, ?)",
    [input.embedUrl, caption]
  );

  const [rows] = await pool.query<LinkedInRow[]>(
    "SELECT id, embed_url, caption, created_at FROM linkedin_posts WHERE id = ? LIMIT 1",
    [result.insertId]
  );

  return {
    id: Number(rows[0].id),
    embedUrl: rows[0].embed_url,
    caption: rows[0].caption ?? "",
    createdAt: toIsoString(rows[0].created_at),
  };
}

export async function deleteLinkedInPost(id: number): Promise<boolean> {
  const pool = await ensureSchema();
  const [result] = await pool.query<mysql.ResultSetHeader>(
    "DELETE FROM linkedin_posts WHERE id = ?",
    [id]
  );
  return result.affectedRows > 0;
}
