import { NextResponse } from "next/server";
import { requireOwnerOnServer } from "@/auth";
import { createFeedPost, getFeedPosts, isDbConfigured } from "@/lib/db";
import {
  validateFeedDraft,
  validateFeedPhotos,
} from "@/lib/feedValidation";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const offset = Number(searchParams.get("offset") ?? "0");
  const limit = Number(searchParams.get("limit") ?? "10");

  const result = await getFeedPosts(
    Number.isFinite(offset) ? offset : 0,
    Number.isFinite(limit) ? limit : 10
  );

  if (!result.configured) {
    return NextResponse.json(
      { items: [], total: 0, hasMore: false, error: result.error },
      { status: 503 }
    );
  }
  if (result.error) {
    return NextResponse.json(
      { items: [], total: 0, hasMore: false, error: result.error },
      { status: 500 }
    );
  }

  return NextResponse.json(result.data);
}

export async function POST(request: Request) {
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

  let body: { content?: unknown; photos?: unknown };
  try {
    body = (await request.json()) as { content?: unknown; photos?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const photosValidation = validateFeedPhotos(body.photos);
  if (!photosValidation.ok) {
    return NextResponse.json({ error: photosValidation.error }, { status: 400 });
  }

  const validation = validateFeedDraft(
    body.content,
    photosValidation.photos.length
  );
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  try {
    const item = await createFeedPost(
      validation.content,
      photosValidation.photos
    );
    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to save feed post.",
      },
      { status: 500 }
    );
  }
}
