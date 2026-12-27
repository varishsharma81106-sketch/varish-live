import { NextResponse } from "next/server";
import { requireOwnerOnServer } from "@/auth";
import { deleteFeedPhotoBlobs } from "@/lib/blobStorage";
import {
  deleteFeedPost,
  getFeedPostById,
  isDbConfigured,
  updateFeedPost,
} from "@/lib/db";
import {
  validateFeedDraft,
  validateFeedPhotos,
} from "@/lib/feedValidation";

interface RouteContext {
  params: Promise<{ id: string }>;
}

async function deleteBlobsBestEffort(pathnames: string[]): Promise<void> {
  if (pathnames.length === 0) {
    return;
  }
  try {
    await deleteFeedPhotoBlobs(pathnames);
  } catch {
    // The database change already succeeded; an orphaned blob is non-fatal.
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const authResult = await requireOwnerOnServer();
  if (!authResult.authorized) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  if (!isDbConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured yet (DATABASE_URL missing)." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  const postId = Number(id);
  if (!Number.isInteger(postId) || postId <= 0) {
    return NextResponse.json({ error: "Invalid post ID." }, { status: 400 });
  }

  let body: { content?: unknown; photos?: unknown };
  try {
    body = (await request.json()) as { content?: unknown; photos?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  try {
    const existing = await getFeedPostById(postId);
    if (!existing) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }

    let photos = existing.photos;
    if (body.photos !== undefined) {
      const photosValidation = validateFeedPhotos(body.photos);
      if (!photosValidation.ok) {
        return NextResponse.json(
          { error: photosValidation.error },
          { status: 400 }
        );
      }
      photos = photosValidation.photos;
    }

    const validation = validateFeedDraft(body.content, photos.length);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const updated = await updateFeedPost(postId, validation.content, photos);
    if (!updated) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }

    await deleteBlobsBestEffort(updated.removedPathnames);
    return NextResponse.json({ item: updated.post });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to update feed post.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const authResult = await requireOwnerOnServer();
  if (!authResult.authorized) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status }
    );
  }

  if (!isDbConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured yet (DATABASE_URL missing)." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  const postId = Number(id);
  if (!Number.isInteger(postId) || postId <= 0) {
    return NextResponse.json({ error: "Invalid post ID." }, { status: 400 });
  }

  try {
    const deleted = await deleteFeedPost(postId);
    if (!deleted) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }
    await deleteBlobsBestEffort(deleted.pathnames);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to delete feed post.",
      },
      { status: 500 }
    );
  }
}
