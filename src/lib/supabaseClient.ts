// src/lib/supabaseClient.ts
import { createClient } from '@supabase/supabase-js';

// Get keys from environment variables
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing Supabase environment variables. Please check your .env file.'
  );
}

// ─────────────────────────────────────────────────────────────
// 🆕 GLOBAL NETWORK CALLBACKS
// ConnectivityContext registers itself here on mount.
// Any fetch failure will flip isOnline → false → OfflineOverlay shows.
// ─────────────────────────────────────────────────────────────
let _notifyFailure: (() => void) | null = null;
let _notifySuccess: (() => void) | null = null;

export function registerNetworkCallbacks(cb: {
  onFailure: () => void;
  onSuccess: () => void;
}) {
  _notifyFailure = cb.onFailure;
  _notifySuccess = cb.onSuccess;
}

// ─────────────────────────────────────────────────────────────
// Friendly, human-readable network errors (kept for API compat)
// ─────────────────────────────────────────────────────────────
export class OfflineError extends Error {
  constructor(message = "You're offline. Check your internet connection and try again.") {
    super(message);
    this.name = 'OfflineError';
  }
}

export class TimeoutError extends Error {
  constructor(message = 'Connection timed out. Check your internet and try again.') {
    super(message);
    this.name = 'TimeoutError';
  }
}

export function humanErrorMessage(error: unknown, fallback = 'Something went wrong. Try again.'): string {
  if (!error) return fallback;

  const name = (error as any)?.name;
  const message = (error as any)?.message ?? String(error);

  if (name === 'OfflineError' || name === 'TimeoutError') return message;

  if (name === 'AbortError') {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return "You're offline. Check your internet connection and try again.";
    }
    return 'Connection timed out. Check your internet and try again.';
  }

  if (
    message.includes('Failed to fetch') ||
    message.includes('NetworkError') ||
    message.includes('Load failed')
  ) {
    return "You're offline. Check your internet connection and try again.";
  }

  if ((error as any)?.code) {
    const code = (error as any).code;
    if (code === '23505') return 'This already exists.';
    if (code === '23503') return 'Related item not found.';
    if (code === '42501') return "You don't have permission for this.";
    return fallback;
  }

  return message || fallback;
}

// Lazy initialization
let supabaseInstance: ReturnType<typeof createClient> | null = null;

const pendingRequests = new Map<string, Promise<any>>();
const queryCache = new Map<string, { data: any; timestamp: number; ttl: number }>();
const DEFAULT_CACHE_TTL = 5 * 60 * 1000;
const LONG_CACHE_TTL = 60 * 60 * 1000;

const isOffline = (): boolean =>
  typeof navigator !== 'undefined' && navigator.onLine === false;

// Shared reachability probe (10s cache)
let _reachability: { value: boolean; at: number } | null = null;
const REACHABILITY_TTL = 10 * 1000;

async function probe(url: string, timeoutMs: number): Promise<boolean> {
  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), timeoutMs);
    await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(t);
    return true;
  } catch {
    return false;
  }
}

export async function isReallyOnline(timeoutMs = 2500): Promise<boolean> {
  if (isOffline()) return false;
  if (_reachability && Date.now() - _reachability.at < REACHABILITY_TTL) {
    return _reachability.value;
  }

  let result = await probe('https://www.google.com/generate_204', timeoutMs);
  if (!result && typeof window !== 'undefined') {
    result = await probe(`${window.location.origin}/favicon.ico`, timeoutMs);
  }

  _reachability = { value: result, at: Date.now() };
  return result;
}

const getCacheTTL = (query: string): number => {
  if (query.includes('profiles') && query.includes('user_id')) return LONG_CACHE_TTL;
  if (query.includes('courses') || query.includes('units')) return LONG_CACHE_TTL;
  if (query.includes('subscription')) return 2 * 60 * 1000;
  if (query.includes('mistakes') || query.includes('progress')) return 30 * 1000;
  return DEFAULT_CACHE_TTL;
};

const cachedFetch = async (
  queryFn: () => Promise<any>,
  queryKey: string,
  options?: { bypassCache?: boolean; ttl?: number }
) => {
  const cacheKey = `supabase_${queryKey}`;

  if (!options?.bypassCache) {
    const cached = queryCache.get(cacheKey);
    if (
      cached &&
      (isOffline() || Date.now() - cached.timestamp < (options?.ttl || cached.ttl))
    ) {
      return cached.data;
    }
  }

  if (pendingRequests.has(queryKey)) {
    return pendingRequests.get(queryKey);
  }

  const promise = queryFn().finally(() => {
    pendingRequests.delete(queryKey);
  });

  pendingRequests.set(queryKey, promise);

  let result: any;
  try {
    result = await promise;
  } catch (err) {
    const stale = queryCache.get(cacheKey);
    if (stale) return stale.data;
    throw err;
  }

  queryCache.set(cacheKey, {
    data: result,
    timestamp: Date.now(),
    ttl: options?.ttl || getCacheTTL(queryKey),
  });

  if (queryCache.size > 100) {
    const now = Date.now();
    for (const [key, value] of queryCache.entries()) {
      if (now - value.timestamp > value.ttl * 2) {
        queryCache.delete(key);
      }
    }
  }

  return result;
};

export const invalidateCache = (pattern?: string) => {
  if (pattern) {
    for (const key of queryCache.keys()) {
      if (key.includes(pattern)) {
        queryCache.delete(key);
      }
    }
  } else {
    queryCache.clear();
  }
};

const AUTH_URL_PATTERN = /\/(auth|token|refresh)\b|grant_type=/i;

export const getSupabase = () => {
  if (!supabaseInstance) {
    supabaseInstance = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: false,
        detectSessionInUrl: true,
        storageKey: 'medrae_auth',
        flowType: 'pkce',
      },
      realtime: { enabled: false },
      global: {
        headers: {
          'X-Client-Info': 'medrae-platform',
          'X-Client-Version': '1.0.16',
        },
        fetch: (url, options) => {
          const callerSignal = (options as any)?.signal as AbortSignal | undefined;
          const isAuthRequest = AUTH_URL_PATTERN.test(String(url));

          const timeoutMs = isAuthRequest ? 6000 : 15000;
          const maxRetries = isAuthRequest ? 0 : 1;

          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

          const onCallerAbort = () => controller.abort();
          if (callerSignal) {
            if (callerSignal.aborted) controller.abort();
            else callerSignal.addEventListener('abort', onCallerAbort, { once: true });
          }

          const cleanup = () => {
            clearTimeout(timeoutId);
            if (callerSignal) {
              callerSignal.removeEventListener('abort', onCallerAbort);
            }
          };

          // 🆕 helper — build a synthetic "network failed" response.
          // Supabase SDK treats non-2xx as a normal error (no rejection →
          // no unhandled promise → no white screen).
          const syntheticResponse = (status: number, message: string) =>
            new Response(
              JSON.stringify({ error: 'network', message }),
              {
                status,
                statusText: status === 504 ? 'Gateway Timeout' : 'Service Unavailable',
                headers: { 'Content-Type': 'application/json' },
              }
            );

          const fetchWithRetry = async (retries: number): Promise<Response> => {
            // 🆕 OFFLINE → return 503, tell context, no throw
            if (isOffline()) {
              cleanup();
              _notifyFailure?.();
              return syntheticResponse(
                503,
                "You're offline. Check your internet connection and try again."
              );
            }

            try {
              const response = await fetch(url, {
                ...options,
                signal: controller.signal,
              });
              cleanup();
              // 🆕 Any HTTP response means the network path worked.
              _notifySuccess?.();
              return response;
            } catch (error) {
              const name = (error as Error).name;

              if (name === 'AbortError') {
                cleanup();
                _notifyFailure?.();
                const offlineNow = isOffline();
                return syntheticResponse(
                  offlineNow ? 503 : 504,
                  offlineNow
                    ? "You're offline. Check your internet connection and try again."
                    : 'Connection timed out. Check your internet and try again.'
                );
              }

              if (retries > 0) {
                return fetchWithRetry(retries - 1);
              }
              cleanup();
              _notifyFailure?.();
              // 🆕 Return synthetic — never throw past this point
              return syntheticResponse(
                503,
                'Network request failed. Check your internet and try again.'
              );
            }
          };

          return fetchWithRetry(maxRetries);
        },
      },
    });
  }
  return supabaseInstance;
};

export const supabase = getSupabase();

// ─────────────────────────────────────────────────────────────
// MANUAL TOKEN REFRESH (unchanged)
// ─────────────────────────────────────────────────────────────
let _refreshing: Promise<void> | null = null;

export async function refreshSessionIfOnline(): Promise<void> {
  if (_refreshing) return _refreshing;

  _refreshing = (async () => {
    try {
      if (isOffline()) return;

      const online = await isReallyOnline();
      if (!online) return;

      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const expiresAt = session.expires_at ?? 0;
      const now = Math.floor(Date.now() / 1000);
      if (expiresAt - now < 300) {
        const { error } = await supabase.auth.refreshSession();
        if (error) {
          if (
            error.message?.toLowerCase().includes('aborted') ||
            error.message?.toLowerCase().includes('abort')
          ) {
            return;
          }
          console.warn('[supabase] refreshSession failed:', error.message);
        }
      }
    } catch (err: any) {
      if (
        err?.name === 'AbortError' ||
        err?.name === 'TimeoutError' ||
        err?.name === 'OfflineError'
      ) {
        return;
      }
      console.warn('[supabase] refreshSessionIfOnline threw:', err);
    } finally {
      _refreshing = null;
    }
  })();

  return _refreshing;
}

// Refresh loop (unchanged)
if (typeof window !== 'undefined') {
  const REFRESH_INTERVAL = 4 * 60 * 1000;
  let refreshTimer: ReturnType<typeof setInterval> | null = null;

  const startRefreshLoop = () => {
    if (refreshTimer) return;
    refreshTimer = setInterval(() => {
      refreshSessionIfOnline().catch(() => { });
    }, REFRESH_INTERVAL);
  };

  const stopRefreshLoop = () => {
    if (refreshTimer) {
      clearInterval(refreshTimer);
      refreshTimer = null;
    }
  };

  window.addEventListener('online', () => {
    _reachability = null;
    refreshSessionIfOnline().catch(() => { });
    startRefreshLoop();
  });

  window.addEventListener('offline', () => {
    _reachability = { value: false, at: Date.now() };
    stopRefreshLoop();
  });

  if (typeof navigator === 'undefined' || navigator.onLine) {
    startRefreshLoop();
    setTimeout(() => {
      refreshSessionIfOnline().catch(() => { });
    }, 3000);
  }
}

// ============================================
// QUERY HELPERS (unchanged)
// ============================================

export async function queryWithCache<T>(
  table: string,
  query: (client: typeof supabase) => Promise<{ data: T | null; error: any }>,
  key: string,
  options?: { bypassCache?: boolean; ttl?: number }
): Promise<T | null> {
  try {
    const result = await cachedFetch(
      async () => {
        const { data, error } = await query(supabase);
        if (error) throw error;
        return data;
      },
      `${table}_${key}`,
      options
    );
    return result;
  } catch (error) {
    console.error(`Query error for ${table}:`, humanErrorMessage(error));
    return null;
  }
}

export async function fetchById<T>(
  table: string,
  id: string | number,
  select = '*'
): Promise<T | null> {
  return queryWithCache<T>(
    table,
    (client) => client.from(table).select(select).eq('id', id).maybeSingle(),
    `id_${id}`,
    { ttl: LONG_CACHE_TTL }
  );
}

export async function fetchUserProfile(userId: string) {
  return queryWithCache(
    'profiles',
    (client) =>
      client.from('profiles').select('*').eq('user_id', userId).maybeSingle(),
    `user_profile_${userId}`,
    { ttl: LONG_CACHE_TTL }
  );
}

// ============================================
// BATCH & PAGINATION (unchanged)
// ============================================

export async function batchQueries<T extends any[]>(
  queries: Array<() => Promise<any>>
): Promise<T> {
  return Promise.all(queries.map((q) => q())) as Promise<T>;
}

export async function paginatedQuery<T>(
  table: string,
  select: string,
  pageSize: number,
  cursor?: { column: string; value: any },
  filters?: Record<string, any>
): Promise<{ data: T[]; nextCursor: any; hasMore: boolean }> {
  let query = supabase.from(table).select(select).limit(pageSize + 1);

  if (cursor) {
    query = query.gt(cursor.column, cursor.value);
  }

  if (filters) {
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        query = query.eq(key, value);
      }
    });
  }

  const { data, error } = await query;

  if (error) {
    console.error(`Pagination error for ${table}:`, humanErrorMessage(error));
    return { data: [], nextCursor: null, hasMore: false };
  }

  const hasMore = (data?.length || 0) > pageSize;
  const items = (data || []).slice(0, pageSize);
  const nextCursor =
    hasMore && items.length > 0
      ? items[items.length - 1][cursor?.column || 'id']
      : null;

  return { data: items as T[], nextCursor, hasMore };
}

// ============================================
// CACHE HELPERS (unchanged)
// ============================================

export const CACHE_KEYS = {
  MICRO_CASE_CARDS: 'micro_case_cards_cache',
  UNIT_COUNTS: 'unitQuestionCounts_v2',
  SUBSCRIPTION_STATUS: 'subscriptionStatus',
  FREE_UNITS: 'freeUnits',
} as const;

export const CACHE_DURATION = 24 * 60 * 60 * 1000;

export interface CachedData<T> {
  data: T;
  timestamp: number;
}

export function getCachedData<T>(key: string): CachedData<T> | null {
  try {
    const cached = localStorage.getItem(key);
    if (!cached) return null;
    const parsed: CachedData<T> = JSON.parse(cached);
    return parsed;
  } catch {
    return null;
  }
}

export function saveCachedData<T>(key: string, data: T): void {
  try {
    const cacheData: CachedData<T> = {
      data,
      timestamp: Date.now(),
    };
    localStorage.setItem(key, JSON.stringify(cacheData));
  } catch (error) {
    console.error(`Failed to save cache for ${key}:`, error);
  }
}

export function isCacheExpired(cached: CachedData<any> | null): boolean {
  if (!cached) return true;
  if (isOffline()) return false;
  return Date.now() - cached.timestamp >= CACHE_DURATION;
}

export function clearCache(key?: string): void {
  if (key) {
    localStorage.removeItem(key);
  } else {
    Object.values(CACHE_KEYS).forEach((cacheKey) => {
      localStorage.removeItem(cacheKey);
    });
    queryCache.clear();
  }
}

export function getRandomItem<T>(items: T[]): T | null {
  if (!items || items.length === 0) return null;
  const randomIndex = Math.floor(Math.random() * items.length);
  return items[randomIndex];
}

let connectionListener: ((isConnected: boolean) => void) | null = null;

export const onConnectionChange = (
  callback: (isConnected: boolean) => void
) => {
  connectionListener = callback;
};

if (typeof window !== 'undefined') {
  const handleOnline = () => {
    console.log('🌐 Connection restored');
    connectionListener?.(true);
  };

  const handleOffline = () => {
    console.log('⚠️ Connection lost — using cached data');
    connectionListener?.(false);
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
}

if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development') {
  (window as any).__SUPABASE_DEBUG__ = {
    getCacheStats: () => ({
      cacheSize: queryCache.size,
      pendingRequests: pendingRequests.size,
    }),
    invalidateCache,
    clearCache,
  };
}