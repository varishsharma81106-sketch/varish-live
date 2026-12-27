/**
 * Tiny in-memory TTL cache for server-side reads (per server instance).
 *
 * Used to cut outbound traffic: LeetCode/GitHub progress is cached for about
 * an hour and public feed reads only briefly. Only *successful* loads are
 * stored — `isCacheable` decides — so a transient outage can never freeze an
 * error message for the whole TTL. Nothing owner-only or secret-bearing is
 * ever put in here; owner-only reads bypass the cache entirely.
 */

interface CacheEntry {
  expiresAt: number;
  value: unknown;
}

declare global {
  var __appServerCache: Map<string, CacheEntry> | undefined;
}

function getCache(): Map<string, CacheEntry> {
  if (!globalThis.__appServerCache) {
    globalThis.__appServerCache = new Map();
  }
  return globalThis.__appServerCache;
}

export async function withServerCache<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
  isCacheable: (value: T) => boolean = () => true
): Promise<T> {
  const cache = getCache();
  const existing = cache.get(key);
  if (existing && existing.expiresAt > Date.now()) {
    return existing.value as T;
  }

  const value = await loader();
  if (isCacheable(value)) {
    cache.set(key, { expiresAt: Date.now() + ttlMs, value });
  } else {
    // Failures are never cached: the next request retries for real.
    cache.delete(key);
  }
  return value;
}

/** Drops cached entries; with a prefix, only keys starting with it. */
export function invalidateServerCache(prefix?: string): void {
  const cache = getCache();
  if (prefix === undefined) {
    cache.clear();
    return;
  }
  for (const key of [...cache.keys()]) {
    if (key.startsWith(prefix)) {
      cache.delete(key);
    }
  }
}