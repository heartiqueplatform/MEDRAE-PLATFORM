// src/components/flashcard/cache.ts
import type { CacheEntry, FlashcardType } from "./types";

export const CACHE_FRESH_MS = 5 * 60 * 1000;        // 5 min
export const CACHE_HARD_STALE_MS = 30 * 60 * 1000;  // 30 min

function cacheKey(userId: string, cardId?: string): string {
    return `medrae_flashcard_v1_${userId}_${cardId || "default"}`;
}

export function readCache(userId: string, cardId?: string): CacheEntry | null {
    try {
        const raw = localStorage.getItem(cacheKey(userId, cardId));
        if (!raw) return null;
        const parsed = JSON.parse(raw) as CacheEntry;
        if (!parsed || typeof parsed.ts !== "number" || !parsed.data) return null;
        const d = parsed.data;
        if (typeof d.id !== "string" || typeof d.text !== "string") return null;
        if (Date.now() - parsed.ts > CACHE_HARD_STALE_MS) {
            localStorage.removeItem(cacheKey(userId, cardId));
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
}

export function writeCache(
    userId: string,
    cardId: string | undefined,
    data: FlashcardType
): void {
    try {
        localStorage.setItem(
            cacheKey(userId, cardId),
            JSON.stringify({ data, ts: Date.now() })
        );
    } catch {
        // quota / serialization failure — ignore
    }
}

export function isFresh(entry: CacheEntry | null): boolean {
    return !!entry && Date.now() - entry.ts < CACHE_FRESH_MS;
}

/** Remove every cached card for a user (used on logout / account switch). */
export function clearFlashcardCache(userId: string): void {
    try {
        const prefix = `medrae_flashcard_v1_${userId}_`;
        const toRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith(prefix)) toRemove.push(k);
        }
        toRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
        // ignore
    }
}