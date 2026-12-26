import { NextResponse } from "next/server";
import { requireOwnerOnServer } from "@/auth";
import { createLinkedInPost, isDbConfigured } from "@/lib/db";
import { extractSafeLinkedInEmbedUrl } from "@/lib/linkedin";

export async function POST(request: Request) {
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

  let body: { embedInput?: unknown; caption?: unknown };
  try {
    body = (await request.json()) as { embedInput?: unknown; caption?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const rawInput = typeof body.embedInput === "string" ? body.embedInput : "";
  const safeUrl = extractSafeLinkedInEmbedUrl(rawInput);
  if (!safeUrl) {
    return NextResponse.json(
      {
        error:
          "Only linkedin.com embed links (https://www.linkedin.com/embed/...) are accepted. All other HTML is rejected.",
      },
      { status: 400 }
    );
  }

  const caption = typeof body.caption === "string" ? body.caption.trim() : "";

  try {
    const item = await createLinkedInPost({ embedUrl: safeUrl, caption });
    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to save LinkedIn embed.",
      },
      { status: 500 }
    );
  }
}
