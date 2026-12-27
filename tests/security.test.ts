import assert from "node:assert/strict";
import test from "node:test";
import { authorizeOwnerEmail, isOwnerEmail } from "../src/lib/owner.ts";
import { extractSafeLinkedInEmbedUrl } from "../src/lib/linkedin.ts";
import { FEED_MAX_CHARS, validateFeedContent } from "../src/lib/feedValidation.ts";
import { computeGitHubStreaks } from "../src/lib/streaks.ts";

test("owner authorization rejects a different Google account and unauthenticated users", () => {
  const owner = "varish@example.com";

  // Unauthenticated
  const unauth = authorizeOwnerEmail(null, {
    authConfigured: true,
    configuredOwnerEmail: owner,
  });
  assert.equal(unauth.authorized, false);
  assert.equal(unauth.status, 401);

  // Different Google account cannot post/edit/delete
  const otherUser = authorizeOwnerEmail("stranger@gmail.com", {
    authConfigured: true,
    configuredOwnerEmail: owner,
  });
  assert.equal(otherUser.authorized, false);
  assert.equal(otherUser.status, 403);

  // Missing OWNER_EMAIL fails closed
  assert.equal(isOwnerEmail("varish@example.com", ""), false);

  // Exact owner (case-insensitive) succeeds
  const allowed = authorizeOwnerEmail("VARISH@example.com", {
    authConfigured: true,
    configuredOwnerEmail: owner,
  });
  assert.equal(allowed.authorized, true);
});

test("feed validation enforces non-empty and 500-character limit", () => {
  assert.equal(validateFeedContent("").ok, false);
  assert.equal(validateFeedContent("   ").ok, false);
  assert.equal(validateFeedContent("a".repeat(FEED_MAX_CHARS + 1)).ok, false);

  const valid = validateFeedContent("  Built my single-page portfolio today.  ");
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.content, "Built my single-page portfolio today.");
  }
});

test("LinkedIn embed parser keeps only linkedin.com/embed URLs and discards other HTML", () => {
  const dirtyEmbed =
    '<div onclick="alert(1)"><script>steal()</script><iframe src="https://www.linkedin.com/embed/feed/update/urn:li:share:71234567890" height="600" width="504" allowfullscreen=""></iframe></div>';
  assert.equal(
    extractSafeLinkedInEmbedUrl(dirtyEmbed),
    "https://www.linkedin.com/embed/feed/update/urn:li:share:71234567890"
  );

  // Rejects insecure, lookalike, or non-embed URLs
  assert.equal(
    extractSafeLinkedInEmbedUrl(
      '<iframe src="http://www.linkedin.com/embed/feed/update/123"></iframe>'
    ),
    null
  );
  assert.equal(
    extractSafeLinkedInEmbedUrl(
      '<iframe src="https://linkedin.com.evil.com/embed/feed/update/123"></iframe>'
    ),
    null
  );
  assert.equal(
    extractSafeLinkedInEmbedUrl(
      '<iframe src="https://www.linkedin.com/in/varish-sharma"></iframe>'
    ),
    null
  );
  assert.equal(extractSafeLinkedInEmbedUrl("<script>alert(1)</script>"), null);
});

test("GitHub streak calculation handles active today, active yesterday, and broken streaks", () => {
  const activeYesterday = computeGitHubStreaks([
    { date: "2026-12-23", count: 2, level: 1 },
    { date: "2026-12-24", count: 3, level: 2 },
    { date: "2026-12-25", count: 1, level: 1 },
    { date: "2026-12-26", count: 0, level: 0 },
  ]);
  assert.equal(activeYesterday.currentStreak, 3);
  assert.equal(activeYesterday.longestStreak, 3);
  assert.equal(activeYesterday.activeDays, 3);

  const broken = computeGitHubStreaks([
    { date: "2026-12-23", count: 4, level: 2 },
    { date: "2026-12-24", count: 2, level: 1 },
    { date: "2026-12-25", count: 0, level: 0 },
    { date: "2026-12-26", count: 0, level: 0 },
  ]);
  assert.equal(broken.currentStreak, 0);
  assert.equal(broken.longestStreak, 2);
});
