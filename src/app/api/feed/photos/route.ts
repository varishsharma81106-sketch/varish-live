import { NextResponse } from "next/server";
import { requireOwnerOnServer } from "@/auth";
import {
  deleteFeedPhotoBlobs,
  isBlobConfigured,
  uploadFeedPhoto,
} from "@/lib/blobStorage";
import { isDbConfigured, isFeedPhotoPathnameInUse } from "@/lib/db";
import {
  FEED_PHOTO_MAX_UPLOAD_BYTES,
  isFeedPhotoPathname,
} from "@/lib/feedValidation";
import { PhotoValidationError } from "@/lib/imageProcessing";

export const runtime = "nodejs";

const BLOB_NOT_CONFIGURED_ERROR =
  "Photo storage is not configured yet (BLOB_READ_WRITE_TOKEN missing).";

export async function POST(request: Request) {
  const authResult = await requireOwnerOnServer();
  if (!authResult.authorized) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  if (!isBlobConfigured()) {
    return NextResponse.json(
      { error: BLOB_NOT_CONFIGURED_ERROR },
      { status: 503 }
    );
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (
    Number.isFinite(contentLength) &&
    contentLength > FEED_PHOTO_MAX_UPLOAD_BYTES + 1024 * 1024
  ) {
    return NextResponse.json(
      { error: "Photo is too large. Choose a photo under 15 MB." },
      { status: 413 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Invalid photo upload." },
      { status: 400 }
    );
  }

  const file = formData.get("photo");
  if (!(file instanceof Blob) || file.size === 0) {
    return NextResponse.json(
      { error: "Choose a JPG, PNG or WebP photo to upload." },
      { status: 400 }
    );
  }
  if (file.size > FEED_PHOTO_MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "Photo is too large. Choose a photo under 15 MB." },
      { status: 413 }
    );
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const photo = await uploadFeedPhoto(buffer);
    return NextResponse.json({ photo }, { status: 201 });
  } catch (err) {
    if (err instanceof PhotoValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to upload photo.",
      },
      { status: 500 }
    );
  }
}

/**
 * Removes a freshly uploaded photo that has not been attached to a saved post
 * (used when the owner removes/cancels a photo before publishing or saving).
 */
export async function DELETE(request: Request) {
  const authResult = await requireOwnerOnServer();
  if (!authResult.authorized) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  if (!isBlobConfigured()) {
    return NextResponse.json(
      { error: BLOB_NOT_CONFIGURED_ERROR },
      { status: 503 }
    );
  }

  if (!isDbConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured yet (DATABASE_URL missing)." },
      { status: 503 }
    );
  }

  const pathname = new URL(request.url).searchParams.get("pathname") ?? "";
  if (!isFeedPhotoPathname(pathname)) {
    return NextResponse.json(
      { error: "Invalid photo path." },
      { status: 400 }
    );
  }

  try {
    if (await isFeedPhotoPathnameInUse(pathname)) {
      return NextResponse.json(
        { error: "Photo is attached to a post." },
        { status: 409 }
      );
    }
    await deleteFeedPhotoBlobs([pathname]);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to delete photo.",
      },
      { status: 500 }
    );
  }
}
