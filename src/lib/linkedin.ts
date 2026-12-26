const ALLOWED_LINKEDIN_HOSTS = new Set(["linkedin.com", "www.linkedin.com"]);

/**
 * Extracts a safe LinkedIn embed URL from pasted embed HTML or a direct URL.
 * Accepts ONLY https://(www.)linkedin.com/embed/... URLs and discards all other HTML.
 */
export function extractSafeLinkedInEmbedUrl(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return null;
  }

  let candidate = trimmed;

  if (trimmed.includes("<")) {
    const iframeMatch = trimmed.match(
      /<iframe\b[^>]*\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i
    );
    if (!iframeMatch) {
      return null;
    }
    candidate = (iframeMatch[1] ?? iframeMatch[2] ?? "").trim();
  }

  if (!candidate || /[\u0000-\u001F\u007F]/.test(candidate)) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:") {
    return null;
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!ALLOWED_LINKEDIN_HOSTS.has(hostname)) {
    return null;
  }

  if (!parsed.pathname.startsWith("/embed/") || parsed.pathname.length <= "/embed/".length) {
    return null;
  }

  return `https://www.linkedin.com${parsed.pathname}${parsed.search}`;
}
