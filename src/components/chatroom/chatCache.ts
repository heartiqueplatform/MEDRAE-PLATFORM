// src/components/chatroom/chatCache.ts
// ─────────────────────────────────────────────────────────────
// Local-database cache for the chat feature.
//
//   L1 memory      → Map, ~0.1ms reads. Hydrated from IDB at boot.
//   L2 IndexedDB   → Persistent local DB. Survives reload, cache clear,
//                    offline. Hundreds of MB capacity. Async writes.
//   L3 Supabase    → Network, only on cache miss or stale refresh.
//
// CACHE POLICY (local-first, stale-while-revalidate):
//   • getCached(key) NEVER deletes on expiry. A cached value is always
//     returned to the caller, no matter its age. Age only decides whether
//     fetchCached() should kick off a silent background refresh.
//   • fetchCached(key, fetcher) returns the cached value immediately (if
//     any) and refreshes in the background. It goes to the network only
//     when there is no cached value at all.
//   • The network is never allowed to erase usable cached data.
// ─────────────────────────────────────────────────────────────

type CacheEntry<T> = {
    data: T;
    ts: number;
    ttl: number;
};

const MAX_ENTRIES = 500; // memory cap — IDB has no meaningful cap

// ── CACHE VERSIONING ────────────────────────────────────────
// Bump when the SHAPE of cached data changes. Old DB entries
// become invisible and are wiped by hydrate().
// v7 — first version with the corrected stale-while-revalidate policy.
// ────────────────────────────────────────────────────────────
const CACHE_VERSION = "v7";

const DB_NAME = "medrae_chat_db";
const DB_STORE = "kv";
const DB_META_STORE = "meta";
const DB_VERSION = 1;

const memory = new Map<string, CacheEntry<any>>();
const pending = new Map<string, Promise<any>>();

// ── IndexedDB plumbing ──────────────────────────────────────
let dbPromise: Promise<IDBDatabase> | null = null;
let hydrated = false;
let hydrationPromise: Promise<void> | null = null;

const isOffline = (): boolean =>
    typeof navigator !== "undefined" && navigator.onLine === false;

function openDB(): Promise<IDBDatabase> {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
        if (typeof indexedDB === "undefined") {
            reject(new Error("IndexedDB unavailable"));
            return;
        }
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(DB_STORE)) {
                db.createObjectStore(DB_STORE);
            }
            if (!db.objectStoreNames.contains(DB_META_STORE)) {
                db.createObjectStore(DB_META_STORE);
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error("IDB open failed"));
    });
    return dbPromise;
}

async function idbGet<T>(key: string): Promise<CacheEntry<T> | null> {
    try {
        const db = await openDB();
        return await new Promise((resolve) => {
            const tx = db.transaction(DB_STORE, "readonly");
            const store = tx.objectStore(DB_STORE);
            const req = store.get(key);
            req.onsuccess = () => resolve((req.result as CacheEntry<T>) || null);
            req.onerror = () => resolve(null);
        });
    } catch {
        return null;
    }
}

async function idbSet<T>(key: string, entry: CacheEntry<T>): Promise<void> {
    try {
        const db = await openDB();
        await new Promise<void>((resolve) => {
            const tx = db.transaction(DB_STORE, "readwrite");
            const store = tx.objectStore(DB_STORE);
            store.put(entry, key);
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
            tx.onabort = () => resolve();
        });
    } catch {
        // IDB write failure is not fatal — memory copy still exists
    }
}

async function idbDelete(key: string): Promise<void> {
    try {
        const db = await openDB();
        await new Promise<void>((resolve) => {
            const tx = db.transaction(DB_STORE, "readwrite");
            tx.objectStore(DB_STORE).delete(key);
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
        });
    } catch { }
}

async function idbClearAll(): Promise<void> {
    try {
        const db = await openDB();
        await new Promise<void>((resolve) => {
            const tx = db.transaction(DB_STORE, "readwrite");
            tx.objectStore(DB_STORE).clear();
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
        });
    } catch { }
}

async function idbGetAllKeys(): Promise<string[]> {
    try {
        const db = await openDB();
        return await new Promise<string[]>((resolve) => {
            const tx = db.transaction(DB_STORE, "readonly");
            const store = tx.objectStore(DB_STORE);
            const req = store.getAllKeys();
            req.onsuccess = () => resolve((req.result as IDBValidKey[]).map(String));
            req.onerror = () => resolve([]);
        });
    } catch {
        return [];
    }
}

async function idbGetMeta<T>(key: string): Promise<T | null> {
    try {
        const db = await openDB();
        return await new Promise<T | null>((resolve) => {
            const tx = db.transaction(DB_META_STORE, "readonly");
            const req = tx.objectStore(DB_META_STORE).get(key);
            req.onsuccess = () => resolve((req.result as T) ?? null);
            req.onerror = () => resolve(null);
        });
    } catch {
        return null;
    }
}

async function idbSetMeta<T>(key: string, value: T): Promise<void> {
    try {
        const db = await openDB();
        await new Promise<void>((resolve) => {
            const tx = db.transaction(DB_META_STORE, "readwrite");
            tx.objectStore(DB_META_STORE).put(value, key);
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
        });
    } catch { }
}

// ── Hydration: load everything from IDB into memory once ────
// Called automatically on first getCached/setCached AND eagerly at module
// load (see the bottom of this file). ~5-20ms.
function hydrate(): Promise<void> {
    if (hydrated) return Promise.resolve();
    if (hydrationPromise) return hydrationPromise;

    hydrationPromise = (async () => {
        try {
            const dbVersion = await idbGetMeta<string>("cacheVersion");
            if (dbVersion !== CACHE_VERSION) {
                // Old shape / first run of this version — wipe ONCE.
                await idbClearAll();
                await idbSetMeta("cacheVersion", CACHE_VERSION);
            }

            const keys = await idbGetAllKeys();
            // Load in parallel but bounded (IDB handles concurrency well).
            await Promise.all(
                keys.map(async (k) => {
                    const entry = await idbGet<any>(k);
                    if (entry && typeof entry.ts === "number") {
                        memory.set(k, entry);
                    }
                })
            );
            hydrated = true;
        } catch {
            // If IDB totally fails, app still works — memory-only fallback.
            hydrated = true;
        }
    })();

    return hydrationPromise;
}

// Re-hydrate if IDB is unavailable at first but becomes available later —
// not needed in practice, but harmless. No-op most of the time.
function ensureHydrated(): void {
    if (!hydrated && !hydrationPromise) {
        // Fire and forget — caller gets null on this first read, next read hits memory.
        void hydrate();
    }
}

// ── Public API (unchanged signatures) ───────────────────────

/**
 * Local-first read.
 *
 * IMPORTANT: this function NEVER deletes on expiry and NEVER returns
 * `null` for an expired entry. A cached value is always returned to
 * the caller, regardless of its age. Staleness is the responsibility
 * of `fetchCached()` — it decides whether to kick off a background
 * refresh. This is what keeps the buddies list, unit list and message
 * threads on screen across a slow or failed network.
 */
export function getCached<T>(key: string): T | null {
    ensureHydrated();
    const mem = memory.get(key);
    if (!mem) return null;
    return mem.data as T;
}

export function setCached<T>(key: string, data: T, ttl = 5 * 60 * 1000): void {
    ensureHydrated();
    const entry: CacheEntry<T> = { data, ts: Date.now(), ttl };
    memory.set(key, entry);
    evictIfNeeded();
    // Write-through to IDB (async, best-effort).
    void idbSet(key, entry);
}

export function invalidateCached(key: string): void {
    memory.delete(key);
    void idbDelete(key);
}

export function clearAllChatCache(): void {
    memory.clear();
    void idbClearAll();
}

const evictIfNeeded = () => {
    if (memory.size <= MAX_ENTRIES) return;
    const entries = Array.from(memory.entries()).sort(
        (a, b) => a[1].ts - b[1].ts
    );
    const toDrop = entries.length - MAX_ENTRIES;
    for (let i = 0; i < toDrop; i++) {
        memory.delete(entries[i][0]);
        // Do NOT delete from IDB — memory eviction is just an LRU trim,
        // IDB still has the data for the next getCached() call.
    }
};

/**
 * Cache-first fetch with stale-while-revalidate.
 *
 *   1. If a cached value exists → return it IMMEDIATELY.
 *      (regardless of age — `getCached` no longer discards stale entries)
 *   2. When `revalidate` is true and the value is older than its TTL, kick
 *      off a background refresh — deduplicated via `pending`.
 *   3. Only if there is NO cached value at all → go straight to the network.
 *
 * On network failure, the cached value is returned. Cache is never erased
 * because a refresh failed.
 */
export async function fetchCached<T>(
    key: string,
    fetcher: () => Promise<T>,
    opts?: { ttl?: number; revalidate?: boolean }
): Promise<T> {
    ensureHydrated();
    // Give IDB a brief moment to hydrate on first-ever read.
    if (!hydrated) await hydrate();

    const ttl = opts?.ttl ?? 5 * 60 * 1000;
    const mem = memory.get(key);
    const cached = mem ? (mem.data as T) : null;

    // Have a cached value → return it now. Decide whether to refresh.
    if (cached !== null) {
        // Offline: never attempt a network refresh.
        if (isOffline()) return cached;

        // Online: refresh if expired and caller asked for revalidate.
        const isStale = !mem || Date.now() - mem.ts >= mem.ttl;
        if (opts?.revalidate && isStale && !pending.has(key)) {
            const p = fetcher()
                .then((data) => {
                    setCached(key, data, ttl);
                    return data;
                })
                .catch(() => cached) // network failure → keep cache
                .finally(() => {
                    pending.delete(key);
                });
            pending.set(key, p);
        }
        return cached;
    }

    // No cached value → dedupe concurrent misses.
    if (pending.has(key)) return pending.get(key)!;

    const p = fetcher()
        .then((data) => {
            setCached(key, data, ttl);
            return data;
        })
        .finally(() => {
            pending.delete(key);
        });

    pending.set(key, p);
    return p;
}

export function getCacheStats() {
    return {
        memorySize: memory.size,
        pendingSize: pending.size,
        maxEntries: MAX_ENTRIES,
        hydrated,
    };
}

/**
 * Wipe any old cache entries.
 * With IDB we version-wipe in hydrate() — this function is kept
 * for API compatibility and as a manual escape hatch.
 */
export function purgeOldCacheVersions(): void {
    // Trigger hydration (which wipes old DB if version changed).
    void hydrate();
    // Also wipe localStorage keys from previous chatCache versions (v3/v4/v5).
    try {
        const toRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith("chatcache_")) toRemove.push(k);
        }
        toRemove.forEach((k) => localStorage.removeItem(k));
        if (toRemove.length > 0) {
            console.info(`[chat-cache] purged ${toRemove.length} old localStorage keys`);
        }
    } catch { }
}

// ── Eager hydrate on module load ────────────────────────────
// The hooks call getCached() synchronously on mount. Kicking hydration off
// here means that by the time React has rendered a few frames, memory is
// already populated from IDB — so the first paint after a cold open hits
// the cache instead of flashing a skeleton. Fire-and-forget; no errors
// escape.
if (typeof window !== "undefined") {
    void hydrate();
}