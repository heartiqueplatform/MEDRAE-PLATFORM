interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number; // in milliseconds
}

class QueryCache {
  private cache: Map<string, CacheEntry<any>> = new Map();
  private inflightRequests: Map<string, Promise<any>> = new Map();

  /**
   * Get or execute a query with automatic caching and deduplication.
   * @param key - Unique cache key
   * @param fetchFn - Function that returns a Promise
   * @param ttl - Time to live in milliseconds (default: 5 minutes)
   * @param opts - { keepStaleOnError?: boolean }
   *   When keepStaleOnError=true and a stale entry exists for `key`,
   *   a fetch failure returns the stale data instead of throwing.
   *   Default false — existing behavior preserved.
   * @returns Cached or fetched data
   */
  async getOrFetch<T>(
    key: string,
    fetchFn: () => Promise<T>,
    ttl: number = 5 * 60 * 1000, // 5 minutes default
    opts: { keepStaleOnError?: boolean } = {}
  ): Promise<T> {
    const { keepStaleOnError = false } = opts;

    // 1. Check if valid cache exists
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.timestamp < cached.ttl) {
      return cached.data;
    }

    // 2. Check if request is already in-flight (deduplication)
    const inflightKey = `__INFLIGHT_${key}`;
    if (this.inflightRequests.has(inflightKey)) {
      return this.inflightRequests.get(inflightKey)!;
    }

    // 3. Execute fetch and cache the Promise (in-flight)
    const promise = fetchFn()
      .then((data) => {
        this.cache.set(key, {
          data,
          timestamp: Date.now(),
          ttl,
        });
        return data;
      })
      .catch((err) => {
        // On failure, optionally return stale data instead of throwing.
        if (keepStaleOnError) {
          const stale = this.cache.get(key);
          if (stale) {
            return stale.data as T;
          }
        }
        throw err;
      })
      .finally(() => {
        this.inflightRequests.delete(inflightKey);
      });

    this.inflightRequests.set(inflightKey, promise);
    return promise;
  }

  /**
   * Set a value directly in cache.
   */
  set<T>(key: string, data: T, ttl: number = 5 * 60 * 1000): void {
    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      ttl,
    });
  }

  /**
   * Get a fresh value from cache (returns null if missing OR expired).
   * Does NOT trigger a fetch.
   */
  get<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) return null;

    if (Date.now() - entry.timestamp < entry.ttl) {
      return entry.data;
    }

    // Expired — leave it for getStale, but do not return it here.
    return null;
  }

  /**
   * Get a value from cache regardless of TTL (stale OK).
   * Returns { data, age } where age is ms since it was cached.
   * Use this for offline fallback / instant paint from stale data.
   * Does NOT trigger a fetch and does NOT delete the entry.
   */
  getStale<T>(key: string): { data: T; age: number } | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    return { data: entry.data as T, age: Date.now() - entry.timestamp };
  }

  /**
   * Invalidate a specific cache entry.
   */
  invalidate(key: string): void {
    this.cache.delete(key);
  }

  /**
   * Invalidate multiple entries by prefix (e.g., "survivalApi:getExamCenters").
   */
  invalidateByPrefix(prefix: string): void {
    const keysToDelete: string[] = [];
    for (const key of this.cache.keys()) {
      if (key.startsWith(prefix)) {
        keysToDelete.push(key);
      }
    }
    keysToDelete.forEach((key) => this.cache.delete(key));
  }

  /**
   * Clear all cache entries.
   */
  clear(): void {
    this.cache.clear();
  }

  /**
   * Get cache statistics (useful for debugging).
   */
  getStats() {
    return {
      cacheSize: this.cache.size,
      inflightRequests: this.inflightRequests.size,
      entries: Array.from(this.cache.keys()),
    };
  }
}

// Export singleton instance
export const queryCache = new QueryCache();

/**
 * Helper to create a cache key from service, method, and params.
 * Keys are sorted so {a:1,b:2} and {b:2,a:1} produce the same cache key.
 */
export function makeCacheKey(
  service: string,
  method: string,
  params?: Record<string, any>
): string {
  let paramStr = "";
  if (params) {
    // Sort keys for deterministic serialization. Handles primitive values
    // and simple nested objects/arrays consistently.
    const sorted: Record<string, any> = {};
    Object.keys(params)
      .sort()
      .forEach((k) => {
        const v = params[k];
        if (v === undefined) return; // skip undefined — same as JSON.stringify
        sorted[k] = v;
      });
    paramStr = JSON.stringify(sorted);
  }
  return `${service}:${method}:${paramStr}`;
}