export const FEED_MAX_CHARS = 500;
export const FEED_MAX_PHOTOS = 4;
export const FEED_PHOTO_MAX_EDGE = 1920;
export const FEED_PHOTO_MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export interface FeedPhoto {
  url: string;
  pathname: string;
  width: number;
  height: number;
}

const FEED_PHOTO_PATHNAME_PATTERN =
  /^feed\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;
const BLOB_PUBLIC_HOST_PATTERN =
  /^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/;

export function isFeedPhotoPathname(value: unknown): value is string {
  return typeof value === "string" && FEED_PHOTO_PATHNAME_PATTERN.test(value);
}

export type FeedValidationResult =
  | { ok: true; content: string }
  | { ok: false; error: string };

export function validateFeedContent(raw: unknown): FeedValidationResult {
  if (typeof raw !== "string") {
    return { ok: false, error: "Post text is required." };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: "Post cannot be empty." };
  }

  if (trimmed.length > FEED_MAX_CHARS) {
    return {
      ok: false,
      error: `Post must be ${FEED_MAX_CHARS} characters or fewer (currently ${trimmed.length}).`,
    };
  }

  return { ok: true, content: trimmed };
}

/**
 * Feed posts may have text, up to 4 photos, or both.
 * Text is optional only when at least one photo is attached.
 */
export function validateFeedDraft(
  rawContent: unknown,
  photoCount: number
): FeedValidationResult {
  if (!Number.isInteger(photoCount) || photoCount < 0) {
    return { ok: false, error: "Invalid number of photos." };
  }
  if (photoCount > FEED_MAX_PHOTOS) {
    return {
      ok: false,
      error: `Up to ${FEED_MAX_PHOTOS} photos are allowed per post.`,
    };
  }

  if (
    rawContent !== undefined &&
    rawContent !== null &&
    typeof rawContent !== "string"
  ) {
    return { ok: false, error: "Post text must be text." };
  }

  const content = typeof rawContent === "string" ? rawContent.trim() : "";
  if (content.length > FEED_MAX_CHARS) {
    return {
      ok: false,
      error: `Post must be ${FEED_MAX_CHARS} characters or fewer (currently ${content.length}).`,
    };
  }

  if (!content && photoCount === 0) {
    return { ok: false, error: "Write something or add at least one photo." };
  }

  return { ok: true, content };
}

export type FeedPhotosValidationResult =
  | { ok: true; photos: FeedPhoto[] }
  | { ok: false; error: string };

function invalidPhotoRef(): { ok: false; error: string } {
  return { ok: false, error: "Photo link is not valid." };
}

function isValidPhotoDimension(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= FEED_PHOTO_MAX_EDGE
  );
}

/**
 * Validates photo references returned by the owner-only upload endpoint.
 * Only our own `feed/<uuid>.<ext>` blobs on a public Vercel Blob host are accepted.
 */
export function validateFeedPhotos(raw: unknown): FeedPhotosValidationResult {
  if (raw === undefined || raw === null) {
    return { ok: true, photos: [] };
  }
  if (!Array.isArray(raw)) {
    return { ok: false, error: "Photos must be a list." };
  }
  if (raw.length > FEED_MAX_PHOTOS) {
    return {
      ok: false,
      error: `Up to ${FEED_MAX_PHOTOS} photos are allowed per post.`,
    };
  }

  const photos: FeedPhoto[] = [];
  const seenPathnames = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return invalidPhotoRef();
    }

    const { url, pathname, width, height } = item as Record<string, unknown>;
    if (typeof url !== "string" || !isFeedPhotoPathname(pathname)) {
      return invalidPhotoRef();
    }
    if (seenPathnames.has(pathname)) {
      return { ok: false, error: "Each photo can only be added once." };
    }

    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return invalidPhotoRef();
    }

    if (
      parsed.protocol !== "https:" ||
      !BLOB_PUBLIC_HOST_PATTERN.test(parsed.hostname.toLowerCase()) ||
      parsed.username ||
      parsed.password ||
      parsed.search ||
      parsed.hash ||
      parsed.pathname !== `/${pathname}`
    ) {
      return invalidPhotoRef();
    }

    if (!isValidPhotoDimension(width) || !isValidPhotoDimension(height)) {
      return { ok: false, error: "Photo dimensions are invalid." };
    }

    seenPathnames.add(pathname);
    photos.push({ url, pathname, width, height });
  }

  return { ok: true, photos };
}
