// src/components/assessment-notes/cache.ts
//
// v2: notes now carry uploader_name / uploader_avatar /
//     uploader_institution (embedded via profiles!notes_uploaded_by_fkey).
//     v1 keys (written before the embed) are removed on mount.

import { CACHE_DURATION } from "./types";

export const NOTES_CACHE_PREFIX = "assessment_notes_v2_";
export const STATS_CACHE_PREFIX = "assessment_stats_";
export const ROLE_CACHE_PREFIX = "resource_role_v1_";

const LEGACY_NOTES_KEY = "cachedAssessmentNotes";
const LEGACY_NOTES_V1_PREFIX = "assessment_notes_v1_";
const LEGACY_GLOBAL_PUBLIC_KEY = "assessment_notes_public";

export const notesMemoryCache = new Map<
    string,
    { data: any[]; timestamp: number }
>();

export const statsMemoryCache = new Map<
    string,
    {
        likes: Record<string, number>;
        views: Record<string, number>;
        bookmarked: string[];
        timestamp: number;
    }
>();

export function notesCacheKey(userId: string | null | undefined): string {
    return `${NOTES_CACHE_PREFIX}${userId ?? "anon"}`;
}

export function statsCacheKey(userId: string | null | undefined): string {
    return `${STATS_CACHE_PREFIX}${userId ?? "anon"}`;
}

export function roleCacheKey(userId: string | null | undefined): string {
    return `${ROLE_CACHE_PREFIX}${userId ?? "anon"}`;
}

export function isFresh(timestamp: number, ttl = CACHE_DURATION): boolean {
    return Date.now() - timestamp < ttl;
}

export function readNotesCache(userId: string | null | undefined): {
    data: any[] | null;
    timestamp: number;
} {
    const key = notesCacheKey(userId);
    const mem = notesMemoryCache.get(key);
    if (mem) return { data: mem.data, timestamp: mem.timestamp };
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return { data: null, timestamp: 0 };
        const parsed = JSON.parse(raw);
        const data = Array.isArray(parsed) ? parsed : parsed?.data;
        const timestamp = Array.isArray(parsed) ? 0 : parsed?.timestamp || 0;
        if (Array.isArray(data) && data.length > 0) {
            notesMemoryCache.set(key, { data, timestamp });
            return { data, timestamp };
        }
    } catch {
        try {
            localStorage.removeItem(key);
        } catch {
            /* ignore */
        }
    }
    return { data: null, timestamp: 0 };
}

export function writeNotesCache(
    userId: string | null | undefined,
    data: any[],
    timestamp = Date.now(),
): void {
    const key = notesCacheKey(userId);
    notesMemoryCache.set(key, { data, timestamp });
    try {
        localStorage.setItem(key, JSON.stringify({ data, timestamp }));
    } catch {
        /* quota — ignore */
    }
}

export function invalidateNotesCache(userId: string | null | undefined): void {
    const key = notesCacheKey(userId);
    notesMemoryCache.delete(key);
    try {
        localStorage.removeItem(key);
    } catch {
        /* ignore */
    }
}

export function readStatsCache(userId: string | null | undefined): {
    likes: Record<string, number> | null;
    views: Record<string, number> | null;
    bookmarked: string[] | null;
    timestamp: number;
} {
    const key = statsCacheKey(userId);
    const mem = statsMemoryCache.get(key);
    if (mem) {
        return {
            likes: mem.likes,
            views: mem.views,
            bookmarked: mem.bookmarked,
            timestamp: mem.timestamp,
        };
    }
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return { likes: null, views: null, bookmarked: null, timestamp: 0 };
        const parsed = JSON.parse(raw);
        const payload = {
            likes: parsed?.likes ?? null,
            views: parsed?.views ?? null,
            bookmarked: parsed?.bookmarked ?? null,
            timestamp: parsed?.timestamp || 0,
        };
        statsMemoryCache.set(key, {
            likes: payload.likes || {},
            views: payload.views || {},
            bookmarked: payload.bookmarked || [],
            timestamp: payload.timestamp,
        });
        return payload;
    } catch {
        return { likes: null, views: null, bookmarked: null, timestamp: 0 };
    }
}

export function writeStatsCache(
    userId: string | null | undefined,
    payload: {
        likes: Record<string, number>;
        views: Record<string, number>;
        bookmarked: string[];
    },
    timestamp = Date.now(),
): void {
    const key = statsCacheKey(userId);
    statsMemoryCache.set(key, { ...payload, timestamp });
    try {
        localStorage.setItem(key, JSON.stringify({ ...payload, timestamp }));
    } catch {
        /* ignore */
    }
}

export function invalidateStatsCache(userId: string | null | undefined): void {
    const key = statsCacheKey(userId);
    statsMemoryCache.delete(key);
    try {
        localStorage.removeItem(key);
    } catch {
        /* ignore */
    }
}

export function cleanupLegacyAssessmentCache(): void {
    try {
        localStorage.removeItem(LEGACY_NOTES_KEY);
        localStorage.removeItem(LEGACY_GLOBAL_PUBLIC_KEY);
        const toRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith(LEGACY_NOTES_V1_PREFIX)) toRemove.push(k);
        }
        toRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
        /* ignore */
    }
    notesMemoryCache.delete(LEGACY_GLOBAL_PUBLIC_KEY);
    for (const key of Array.from(notesMemoryCache.keys())) {
        if (key.startsWith(LEGACY_NOTES_V1_PREFIX)) notesMemoryCache.delete(key);
    }
}

export function pruneAssessmentCaches(currentUserId: string | null): void {
    const keep = new Set<string>([
        notesCacheKey(currentUserId),
        statsCacheKey(currentUserId),
    ]);
    try {
        const toRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (!k) continue;
            if (
                (k.startsWith(NOTES_CACHE_PREFIX) || k.startsWith(STATS_CACHE_PREFIX)) &&
                !keep.has(k)
            ) {
                toRemove.push(k);
            }
        }
        toRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
        /* ignore */
    }
    for (const key of Array.from(notesMemoryCache.keys())) {
        if (key.startsWith(NOTES_CACHE_PREFIX) && key !== notesCacheKey(currentUserId)) {
            notesMemoryCache.delete(key);
        }
    }
    for (const key of Array.from(statsMemoryCache.keys())) {
        if (key.startsWith(STATS_CACHE_PREFIX) && key !== statsCacheKey(currentUserId)) {
            statsMemoryCache.delete(key);
        }
    }
}