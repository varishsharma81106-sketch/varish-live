export const FEED_MAX_CHARS = 500;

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
