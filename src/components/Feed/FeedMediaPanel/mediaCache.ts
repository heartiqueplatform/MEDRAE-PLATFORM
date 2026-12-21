// components/Feed/FeedMediaPanel/mediaCache.ts
// Caches, TTLs and localStorage persistence for the feed media panel.
// Pure data utilities — no React, no Supabase.

export const STATS_TTL_MS = 5 * 60 * 1000;     // 5 min
export const COMMENTS_TTL_MS = 60 * 1000;      // 1 min

export const STATS_CACHE_PREFIX = "feed_img_stats_v1_";
export const COMMENTS_CACHE_PREFIX = "feed_img_comments_v1_";
export const ASPECT_CACHE_PREFIX = "feed_img_aspect_v1_";
export const SEEN_SESSION_PREFIX = "feed_img_seen_v1_";

export type StatsEnvelope = {
    likes: number;
    comments: number;
    hasLiked: boolean;
    at: number;
};

export type CommentsEnvelope = { data: any[]; at: number };

export const statsCache = new Map<string, StatsEnvelope>();
export const commentsCache = new Map<string, CommentsEnvelope>();
export const pendingRequests = new Map<string, Promise<any>>();
export const groupAspectCache = new Map<string, number>();

export function clearMediaPanelCaches() {
    statsCache.clear();
    commentsCache.clear();
    pendingRequests.clear();
    groupAspectCache.clear();
}

export function getStatsCacheKey(userId: string, imageId: string) {
    return `${userId}_${imageId}`;
}

export function readLS<T>(key: string): T | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        return JSON.parse(raw) as T;
    } catch {
        return null;
    }
}

export function writeLS(key: string, value: any) {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch { /* quota */ }
}

export function readStatsFromLS(userId: string, imageId: string) {
    return readLS<StatsEnvelope>(
        STATS_CACHE_PREFIX + getStatsCacheKey(userId, imageId)
    );
}

export function writeStatsToLS(userId: string, imageId: string, stats: StatsEnvelope) {
    writeLS(STATS_CACHE_PREFIX + getStatsCacheKey(userId, imageId), stats);
}

export function readCommentsFromLS(imageId: string) {
    return readLS<CommentsEnvelope>(COMMENTS_CACHE_PREFIX + imageId);
}

export function writeCommentsToLS(imageId: string, data: any[], at: number) {
    writeLS(COMMENTS_CACHE_PREFIX + imageId, { data, at });
}

export function readAspectFromLS(groupKey: string): number | null {
    const v = readLS<{ ratio: number }>(ASPECT_CACHE_PREFIX + groupKey);
    return v?.ratio ?? null;
}

export function writeAspectToLS(groupKey: string, ratio: number) {
    writeLS(ASPECT_CACHE_PREFIX + groupKey, { ratio });
}

export function isStatsFresh(at: number): boolean {
    return Date.now() - at < STATS_TTL_MS;
}

export function isCommentsFresh(at: number): boolean {
    return Date.now() - at < COMMENTS_TTL_MS;
}

export function isOffline(): boolean {
    return typeof navigator !== "undefined" && navigator.onLine === false;
}