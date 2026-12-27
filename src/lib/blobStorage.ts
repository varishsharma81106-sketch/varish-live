import { randomUUID } from "node:crypto";
import { del, put } from "@vercel/blob";
import {
  isFeedPhotoPathname,
  type FeedPhoto,
} from "./feedValidation.ts";
import { processPhoto } from "./imageProcessing.ts";

const FEED_BLOB_PREFIX = "feed/";

/**
 * True when the Vercel Blob SDK has usable credentials:
 * - BLOB_READ_WRITE_TOKEN locally / in deployments that enabled it, or
 * - BLOB_STORE_ID + Vercel OIDC (automatic on Vercel, or VERCEL_OIDC_TOKEN locally).
 */
export function isBlobConfigured(): boolean {
  if (process.env.BLOB_READ_WRITE_TOKEN?.trim()) {
    return true;
  }
  const hasStoreId = Boolean(process.env.BLOB_STORE_ID?.trim());
  const hasOidcToken = Boolean(
    process.env.VERCEL_OIDC_TOKEN?.trim() || process.env.VERCEL === "1"
  );
  return hasStoreId && hasOidcToken;
}

/**
 * Prefer BLOB_READ_WRITE_TOKEN when present so a stale locally pulled
 * VERCEL_OIDC_TOKEN does not take precedence over a valid token.
 */
function blobAuthOptions(): { token: string } | undefined {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  return token ? { token } : undefined;
}

export async function uploadFeedPhoto(input: Buffer): Promise<FeedPhoto> {
  const processed = await processPhoto(input);
  const pathname = `${FEED_BLOB_PREFIX}${randomUUID()}.${processed.extension}`;

  const blob = await put(pathname, processed.buffer, {
    access: "public",
    contentType: processed.contentType,
    addRandomSuffix: false,
    cacheControlMaxAge: 60 * 60 * 24 * 365,
    ...(blobAuthOptions() ?? {}),
  });

  return {
    url: blob.url,
    pathname: blob.pathname,
    width: processed.width,
    height: processed.height,
  };
}

export async function deleteFeedPhotoBlobs(pathnames: string[]): Promise<void> {
  const validPathnames = Array.from(
    new Set(pathnames.filter((pathname) => isFeedPhotoPathname(pathname)))
  );
  if (validPathnames.length === 0) {
    return;
  }
  await del(validPathnames, blobAuthOptions());
}
