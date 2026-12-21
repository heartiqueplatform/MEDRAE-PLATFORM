// src/components/dailystatus/feedCache.ts
// Module-level cache + persistent localStorage mirror + in-flight dedupe
// for the daily feed.
//
// Policy: local-first, stale-while-revalidate. The cached feed is returned
// immediately, regardless of age — staleness only decides whether a silent
// background refresh should run. Never wiped on a network failure.
//
// Persistence: localStorage key "daily_feed_v1:<userId>" holds the last
// successful feed (posts + latestCreatedAt). This is what lets the feed
// survive an offline app reopen. Cleared per user on logout / account
// switch via clearFeedCacheFor(userId).

export const FEED_TTL_MS = 60_000;            // 60s fresh window
export const FEED_HARD_STALE_MS = 10 * 60_000; // 10 min hard stale

const LS_PREFIX = "daily_feed_v1:";

export type FeedCacheEntry = {
    userId: string;
    posts: any[];
    fetchedAt: number;
    latestCreatedAt: string | null;
};

const feedCache = new Map<string, FeedCacheEntry>();
const feedInFlight = new Map<string, Promise<void>>();

function lsKey(userId: string): string {
    return `${LS_PREFIX}${userId}`;
}

function readFromLS(userId: string): FeedCacheEntry | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(lsKey(userId));
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.posts)) return null;
        return {
            userId,
            posts: parsed.posts,
            fetchedAt: Number(parsed.fetchedAt ?? 0),
            latestCreatedAt: parsed.latestCreatedAt ?? null,
        };
    } catch {
        return null;
    }
}

function writeToLS(entry: FeedCacheEntry): void {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(
            lsKey(entry.userId),
            JSON.stringify({
                posts: entry.posts,
                fetchedAt: entry.fetchedAt,
                latestCreatedAt: entry.latestCreatedAt,
            })
        );
    } catch {
        /* quota — not fatal */
    }
}

function removeFromLS(userId: string): void {
    if (typeof window === "undefined") return;
    try {
        localStorage.removeItem(lsKey(userId));
    } catch { /* ignore */ }
}

/**
 * Read the cached feed.
 * Memory first, then localStorage (so a cold reopen offline still gets
 * yesterday's feed). Never discarded on TTL expiry — the caller decides
 * whether to refresh.
 */
export function readFeedCache(userId: string): FeedCacheEntry | null {
    const mem = feedCache.get(userId);
    if (mem) return mem;
    const ls = readFromLS(userId);
    if (ls) {
        feedCache.set(userId, ls);
        return ls;
    }
    return null;
}

export function isFeedFresh(entry: FeedCacheEntry | null): boolean {
    if (!entry) return false;
    return Date.now() - entry.fetchedAt < FEED_TTL_MS;
}

export function isFeedUsable(entry: FeedCacheEntry | null): boolean {
    // "usable" = not beyond the hard stale window. Anything past that
    // is still returned (so the UI never blanks), but should be refreshed
    // even if the user is offline — the hook decides.
    if (!entry) return false;
    return Date.now() - entry.fetchedAt <= FEED_HARD_STALE_MS;
}

export function writeFeedCache(entry: FeedCacheEntry): void {
    feedCache.set(entry.userId, entry);
    writeToLS(entry);
}

export function patchFeedCache(
    userId: string,
    updater: (posts: any[]) => any[]
): void {
    const e = feedCache.get(userId);
    if (!e) return;
    const next: FeedCacheEntry = { ...e, posts: updater(e.posts) };
    feedCache.set(userId, next);
    writeToLS(next);
}

export function getInFlight(userId: string): Promise<void> | undefined {
    return feedInFlight.get(userId);
}

export function setInFlight(userId: string, p: Promise<void>): void {
    feedInFlight.set(userId, p);
}

export function clearInFlight(userId: string): void {
    feedInFlight.delete(userId);
}

/**
 * Wipe the cache for a specific user — call on logout or account switch.
 * Other users' caches stay intact.
 */
export function clearFeedCacheFor(userId: string): void {
    feedCache.delete(userId);
    feedInFlight.delete(userId);
    removeFromLS(userId);
}