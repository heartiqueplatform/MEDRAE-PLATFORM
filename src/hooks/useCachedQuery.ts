import { useEffect, useState, useCallback, useRef, useMemo } from "react";
import { queryCache } from "@/lib/queryCache";

interface UseCachedQueryOptions {
  /** Cache TTL in milliseconds (default: 5 minutes) */
  ttl?: number;
  /** If true, skip fetching on mount */
  skip?: boolean;
  /** Called when fetch succeeds */
  onSuccess?: (data: any) => void;
  /** Called when fetch fails */
  onError?: (error: Error) => void;
}

interface UseCachedQueryResult<T> {
  data: T | null;
  loading: boolean;
  /** True while a background refresh is running while data is already visible */
  isRefreshing: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

/**
 * Hook for fetching data with caching and deduplication.
 *
 * Cache-first behavior:
 *  - If a fresh entry exists for `key`, it is returned synchronously on mount
 *    (no loading state, no fetch).
 *  - If a stale entry exists, it is painted immediately (no skeleton) and a
 *    background refresh runs. On failure, stale data stays visible.
 *  - Only when no entry exists at all does `loading` become true.
 *
 * Caller contract:
 *   useCachedQuery(key, fetchFn, deps, options)
 * - `key`     — cache key. Changing it refetches.
 * - `fetchFn` — the async fetcher. Its identity is stabilized via ref; changing
 *               it alone does NOT trigger a refetch. Put anything that should
 *               trigger a refetch into `deps`.
 * - `deps`    — values that, when changed, trigger a refetch (like useEffect deps).
 *               Compared via JSON.stringify; pass primitives only.
 * - `options` — { ttl, skip, onSuccess, onError }. Callback identities are
 *               stabilized via ref; changing them does NOT trigger a refetch.
 */
export function useCachedQuery<T>(
  key: string,
  fetchFn: () => Promise<T>,
  deps: any[] = [],
  options: UseCachedQueryOptions = {}
): UseCachedQueryResult<T> {
  const { ttl = 5 * 60 * 1000, skip = false, onSuccess, onError } = options;

  // Seed synchronously from cache so the first render already has data
  // when an entry exists (fresh or stale).
  const [data, setData] = useState<T | null>(() => {
    if (skip) return null;
    const fresh = queryCache.get<T>(key);
    if (fresh !== null) return fresh;
    const stale = queryCache.getStale<T>(key);
    return stale ? stale.data : null;
  });

  const [loading, setLoading] = useState<boolean>(() => {
    if (skip) return false;
    // If any entry exists (fresh or stale) we already have something to show.
    const fresh = queryCache.get<T>(key);
    if (fresh !== null) return false;
    const stale = queryCache.getStale<T>(key);
    if (stale) return false;
    return true;
  });

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const isMountedRef = useRef(true);
  const hasDataRef = useRef(data !== null);

  const fetchFnRef = useRef(fetchFn);
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  fetchFnRef.current = fetchFn;
  onSuccessRef.current = onSuccess;
  onErrorRef.current = onError;

  const depsKey = useMemo(() => {
    try {
      return JSON.stringify(deps ?? []);
    } catch {
      return String(Date.now());
    }
  }, [deps]);

  const fetchData = useCallback(async () => {
    if (skip) {
      setLoading(false);
      return;
    }

    try {
      // If we already have visible data, this is a background refresh.
      const showingExisting = hasDataRef.current;
      if (showingExisting) {
        setIsRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      const result = await queryCache.getOrFetch(
        key,
        () => fetchFnRef.current(),
        ttl,
        { keepStaleOnError: true }
      );

      if (isMountedRef.current) {
        setData((result ?? null) as T | null);
        hasDataRef.current = result !== null && result !== undefined;
        onSuccessRef.current?.(result);
      }
    } catch (err) {
      if (isMountedRef.current) {
        const e = err instanceof Error ? err : new Error(String(err));
        setError(e);
        onErrorRef.current?.(e);
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [key, ttl, skip, depsKey]);

  useEffect(() => {
    isMountedRef.current = true;

    // Re-seed from cache when the key changes so navigating between ids
    // paints instantly if that id is cached.
    if (!skip) {
      const fresh = queryCache.get<T>(key);
      if (fresh !== null) {
        setData(fresh);
        hasDataRef.current = true;
        setLoading(false);
      } else {
        const stale = queryCache.getStale<T>(key);
        if (stale) {
          setData(stale.data);
          hasDataRef.current = true;
          setLoading(false);
        } else {
          hasDataRef.current = false;
          setLoading(true);
        }
      }
    }

    fetchData();

    return () => {
      isMountedRef.current = false;
    };
  }, [fetchData, key, skip]);

  const refetch = useCallback(async () => {
    queryCache.invalidate(key);
    hasDataRef.current = false;
    await fetchData();
  }, [key, fetchData]);

  return { data, loading, isRefreshing, error, refetch };
}

/**
 * Advanced hook with more control over caching behavior.
 * Same cache-first + stale-paint strategy as useCachedQuery.
 */
export function useCachedQueryAdvanced<T>(
  key: string,
  fetchFn: () => Promise<T>,
  options: UseCachedQueryOptions & {
    /** If true, always refetch even if cached */
    forceRefresh?: boolean;
    /** Retry failed requests N times */
    retry?: number;
    /** Delay between retries in ms */
    retryDelay?: number;
  } = {}
): UseCachedQueryResult<T> & {
  /** Force invalidate cache and refetch */
  invalidate: () => Promise<void>;
  /** Get current cache value without triggering fetch */
  getCached: () => T | null;
} {
  const {
    forceRefresh = false,
    retry = 0,
    retryDelay = 1000,
    ...baseOptions
  } = options;
  const { ttl = 5 * 60 * 1000, skip = false, onSuccess, onError } = baseOptions;

  const [data, setData] = useState<T | null>(() => {
    if (skip) return null;
    const fresh = queryCache.get<T>(key);
    if (fresh !== null) return fresh;
    const stale = queryCache.getStale<T>(key);
    return stale ? stale.data : null;
  });

  const [loading, setLoading] = useState<boolean>(() => {
    if (skip) return false;
    const fresh = queryCache.get<T>(key);
    if (fresh !== null) return false;
    const stale = queryCache.getStale<T>(key);
    if (stale) return false;
    return true;
  });

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const isMountedRef = useRef(true);
  const hasDataRef = useRef(data !== null);
  const retryCountRef = useRef(0);

  const fetchFnRef = useRef(fetchFn);
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  fetchFnRef.current = fetchFn;
  onSuccessRef.current = onSuccess;
  onErrorRef.current = onError;

  const fetchWithRetry = useCallback(async (): Promise<T> => {
    retryCountRef.current = 0;

    const wrappedFetch = async (): Promise<T> => {
      try {
        return await fetchFnRef.current();
      } catch (err) {
        if (retryCountRef.current < retry) {
          retryCountRef.current++;
          await new Promise((res) => setTimeout(res, retryDelay));
          return wrappedFetch();
        }
        throw err;
      }
    };

    if (forceRefresh) {
      queryCache.invalidate(key);
    }

    return await queryCache.getOrFetch(key, wrappedFetch, ttl, {
      keepStaleOnError: true,
    });
  }, [key, forceRefresh, retry, retryDelay, ttl]);

  const fetchData = useCallback(async () => {
    if (skip) {
      setLoading(false);
      return;
    }

    try {
      const showingExisting = hasDataRef.current;
      if (showingExisting) {
        setIsRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      const result = await fetchWithRetry();

      if (isMountedRef.current) {
        setData((result ?? null) as T | null);
        hasDataRef.current = result !== null && result !== undefined;
        onSuccessRef.current?.(result);
      }
    } catch (err) {
      if (isMountedRef.current) {
        const e = err instanceof Error ? err : new Error(String(err));
        setError(e);
        onErrorRef.current?.(e);
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [fetchWithRetry, skip]);

  useEffect(() => {
    isMountedRef.current = true;

    if (!skip) {
      const fresh = queryCache.get<T>(key);
      if (fresh !== null) {
        setData(fresh);
        hasDataRef.current = true;
        setLoading(false);
      } else {
        const stale = queryCache.getStale<T>(key);
        if (stale) {
          setData(stale.data);
          hasDataRef.current = true;
          setLoading(false);
        } else {
          hasDataRef.current = false;
          setLoading(true);
        }
      }
    }

    fetchData();

    return () => {
      isMountedRef.current = false;
    };
  }, [fetchData, key, skip]);

  const refetch = useCallback(async () => {
    queryCache.invalidate(key);
    hasDataRef.current = false;
    await fetchData();
  }, [key, fetchData]);

  const invalidate = useCallback(async () => {
    queryCache.invalidate(key);
    hasDataRef.current = false;
    await fetchData();
  }, [key, fetchData]);

  const getCached = useCallback(() => {
    return queryCache.get<T>(key);
  }, [key]);

  return { data, loading, isRefreshing, error, refetch, invalidate, getCached };
}