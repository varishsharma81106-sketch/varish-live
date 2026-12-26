import { NextResponse } from "next/server";
import { requireOwnerOnServer } from "@/auth";
import { deleteLinkedInPost, isDbConfigured } from "@/lib/db";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function DELETE(_request: Request, context: RouteContext) {
  const authResult = await requireOwnerOnServer();
  if (!authResult.authorized) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  if (!isDbConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured yet (DATABASE_URL missing)." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  const itemId = Number(id);
  if (!Number.isInteger(itemId) || itemId <= 0) {
    return NextResponse.json({ error: "Invalid LinkedIn post ID." }, { status: 400 });
  }

  try {
    const deleted = await deleteLinkedInPost(itemId);
    if (!deleted) {
      return NextResponse.json(
        { error: "LinkedIn post not found." },
        { status: 404 }
      );
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to delete LinkedIn embed.",
      },
      { status: 500 }
    );
  }
}
