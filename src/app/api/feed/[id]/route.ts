import { NextResponse } from "next/server";
import { requireOwnerOnServer } from "@/auth";
import { deleteFeedPost, isDbConfigured, updateFeedPost } from "@/lib/db";
import { validateFeedContent } from "@/lib/feedValidation";

interface RouteContext {
  params: Promise<{ id: string }>;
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

  let body: { content?: unknown };
  try {
    body = (await request.json()) as { content?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const validation = validateFeedContent(body.content);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  try {
    const item = await updateFeedPost(postId, validation.content);
    if (!item) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }
    return NextResponse.json({ item });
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
