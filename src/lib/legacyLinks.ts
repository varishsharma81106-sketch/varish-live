export const PROGRESS_REDIRECT_PATH = "/me#leetcode";

const LEGACY_HASH_TARGETS = new Map<string, string>([
  ["#leetcode", "/me#leetcode"],
  ["#github", "/me#github"],
  ["#linkedin", "/me#linkedin"],
  ["#feed", "/feed"],
]);

/**
 * Maps old single-page section hashes (`/#leetcode`, `/#github`, `/#linkedin`,
 * `/#feed`) to their new pages. Returns null for unrelated hashes.
 */
export function getLegacyHashRedirect(hash: string): string | null {
  return LEGACY_HASH_TARGETS.get(hash.trim().toLowerCase()) ?? null;
}
