// src/components/MicroCase/comments/cache.ts
import type { CommentNode, CommentsCacheEnvelope, CommentVariant } from "./types";

const COMMENTS_CACHE_PREFIX = "micro_comments_v1_";
const COMMENTS_TTL_MS = 2 * 60 * 1000;
const PROFILE_CACHE_PREFIX = "comment_profile_v1_";
const PROFILE_TTL_MS = 30 * 60 * 1000;

export function commentsCacheKey(
    variant: CommentVariant,
    userId: string | null,
    cardId: string
): string {
    return `${COMMENTS_CACHE_PREFIX}${variant}_${userId ?? "anon"}_${cardId}`;
}

export function readCommentsCache(key: string): CommentsCacheEnvelope | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as CommentsCacheEnvelope;
        if (!parsed || !Array.isArray(parsed.tree)) return null;
        if (Date.now() - (parsed.ts ?? 0) > COMMENTS_TTL_MS) return null;
        return parsed;
    } catch {
        return null;
    }
}

export function writeCommentsCacheNow(key: string, tree: CommentNode[]): void {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(key, JSON.stringify({ tree, ts: Date.now() }));
    } catch {
        /* quota */
    }
}

/* Profile cache — module-level Map (per session). */
const profileCache = new Map<string, { name: string; avatar_url: string | null; ts: number }>();

export function getProfileCacheEntry(userId: string) {
    const cached = profileCache.get(userId);
    if (cached && Date.now() - cached.ts < PROFILE_TTL_MS) return cached;
    return null;
}

export function setProfileCacheEntry(
    userId: string,
    name: string,
    avatar_url: string | null
): void {
    profileCache.set(userId, { name, avatar_url, ts: Date.now() });
}

/** Clear every cached comment key for a user (logout / account switch). */
export function clearCommentsCacheForUser(userId: string): void {
    try {
        const needle = `_${userId}_`;
        const toRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith(COMMENTS_CACHE_PREFIX) && k.includes(needle)) {
                toRemove.push(k);
            }
        }
        toRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
        /* ignore */
    }
}