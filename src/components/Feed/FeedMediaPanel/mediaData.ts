// components/Feed/FeedMediaPanel/mediaData.ts
// Supabase data-fetching helpers for the feed media panel.
// Pure functions — no React. All reads are cache-first and offline-safe.

import {
    statsCache,
    commentsCache,
    pendingRequests,
    getStatsCacheKey,
    readStatsFromLS,
    writeStatsToLS,
    readCommentsFromLS,
    writeCommentsToLS,
    isStatsFresh,
    isCommentsFresh,
    isOffline,
    SEEN_SESSION_PREFIX,
} from "./mediaCache";

export const STATS_TIMEOUT_MS = 6000;
export const COMMENTS_TIMEOUT_MS = 6000;

export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    return Promise.race([
        promise,
        new Promise<T>((_, reject) =>
            setTimeout(() => reject(new Error("timeout")), ms)
        ),
    ]);
}

export async function fetchStatsBatch(
    supabase: any,
    userId: string,
    imageIds: string[]
) {
    if (!userId || imageIds.length === 0) return new Map();

    // Offline → serve from cache only.
    if (isOffline()) {
        const map = new Map<
            string,
            { likes: number; comments: number; hasLiked: boolean }
        >();
        for (const id of imageIds) {
            const cached =
                statsCache.get(getStatsCacheKey(userId, id)) ??
                readStatsFromLS(userId, id);
            if (cached) {
                map.set(id, {
                    likes: cached.likes,
                    comments: cached.comments,
                    hasLiked: cached.hasLiked,
                });
            }
        }
        return map;
    }

    const key = `stats_batch_${userId}_${imageIds.join(",")}`;
    if (pendingRequests.has(key)) return pendingRequests.get(key);

    const promise = (async () => {
        try {
            const { data, error } = await withTimeout(
                Promise.resolve(
                    supabase.rpc("get_image_stats_batch", {
                        p_user_id: userId,
                        p_image_ids: imageIds,
                    })
                ),
                STATS_TIMEOUT_MS
            );

            const map = new Map<
                string,
                { likes: number; comments: number; hasLiked: boolean }
            >();
            if (!error && data) {
                for (const row of data) {
                    const stats = {
                        likes: Number(row.likes_count ?? 0),
                        comments: Number(row.comments_count ?? 0),
                        hasLiked: !!row.has_liked,
                    };
                    map.set(row.image_id, stats);
                    const envelope = { ...stats, at: Date.now() };
                    statsCache.set(getStatsCacheKey(userId, row.image_id), envelope);
                    writeStatsToLS(userId, row.image_id, envelope);
                }
            }
            return map;
        } catch {
            const fallback = new Map();
            for (const id of imageIds) {
                const cached =
                    statsCache.get(getStatsCacheKey(userId, id)) ??
                    readStatsFromLS(userId, id);
                if (cached) {
                    fallback.set(id, {
                        likes: cached.likes,
                        comments: cached.comments,
                        hasLiked: cached.hasLiked,
                    });
                }
            }
            return fallback;
        } finally {
            pendingRequests.delete(key);
        }
    })();

    pendingRequests.set(key, promise);
    return promise;
}

export async function fetchComments(
    supabase: any,
    imageId: string
): Promise<any[]> {
    // 1) In-memory cache
    const memCached = commentsCache.get(imageId);
    if (memCached && isCommentsFresh(memCached.at)) return memCached.data;

    // 2) localStorage cache
    const lsCached = readCommentsFromLS(imageId);
    if (lsCached && isCommentsFresh(lsCached.at)) {
        commentsCache.set(imageId, lsCached);
        return lsCached.data;
    }

    // 3) Offline → serve whatever stale cache exists, else []
    if (isOffline()) {
        return lsCached?.data ?? memCached?.data ?? [];
    }

    try {
        const { data } = await withTimeout(
            Promise.resolve(
                supabase
                    .from("qfeed_images_comments")
                    .select(
                        "id, content, created_at, user_id, profiles(name, avatar_url)"
                    )
                    .eq("image_id", imageId)
                    .order("created_at", { ascending: true })
                    .limit(50)
            ),
            COMMENTS_TIMEOUT_MS
        );
        const rows = data || [];
        const envelope = { data: rows, at: Date.now() };
        commentsCache.set(imageId, envelope);
        writeCommentsToLS(imageId, rows, envelope.at);
        return rows;
    } catch {
        // Fall back to stale cache if present
        return lsCached?.data ?? memCached?.data ?? [];
    }
}

export function markImageSeen(supabase: any, userId: string, imageId: string) {
    if (isOffline()) return;
    // One-shot per image per session — avoids refire on remount.
    const key = SEEN_SESSION_PREFIX + imageId;
    try {
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, "1");
    } catch { /* storage blocked — fall through */ }

    supabase
        .rpc("mark_feed_group_seen", {
            p_user_id: userId,
            p_image_id: imageId,
        })
        .then(({ error }: any) => {
            if (error && !isOffline()) {
                console.warn(
                    "[MediaPanel] mark_feed_group_seen failed:",
                    error.message
                );
            }
        });
}