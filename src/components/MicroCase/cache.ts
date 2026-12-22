// src/components/MicroCase/cache.ts
import type { MicroCaseCardType, UserStateCache } from "./types";

export const USER_STATE_TTL_MS = 5 * 60 * 1000;
const USER_STATE_CACHE_PREFIX = "microcase_userstate_v1_";
const LAST_CARD_CACHE_PREFIX = "microcase_lastcard_v1_";

export function readUserStateCache(userId: string, cardId: string): UserStateCache | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(`${USER_STATE_CACHE_PREFIX}${userId}_${cardId}`);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as UserStateCache;
        if (!parsed || typeof parsed !== "object") return null;
        return parsed;
    } catch {
        return null;
    }
}

export function writeUserStateCache(
    userId: string,
    cardId: string,
    state: Omit<UserStateCache, "ts">
): void {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(
            `${USER_STATE_CACHE_PREFIX}${userId}_${cardId}`,
            JSON.stringify({ ...state, ts: Date.now() })
        );
    } catch {
        /* quota — ignore */
    }
}

export function isUserStateFresh(cached: UserStateCache | null): boolean {
    return !!cached && Date.now() - cached.ts < USER_STATE_TTL_MS;
}

export function readLastCard(userId: string): MicroCaseCardType | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(`${LAST_CARD_CACHE_PREFIX}${userId}`);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed?.card ?? null;
    } catch {
        return null;
    }
}

export function writeLastCard(userId: string, card: MicroCaseCardType): void {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(
            `${LAST_CARD_CACHE_PREFIX}${userId}`,
            JSON.stringify({ card, ts: Date.now() })
        );
    } catch {
        /* quota — ignore */
    }
}

/** Remove every cached micro-case key for a user (logout / account switch). */
export function clearMicroCaseCache(userId: string): void {
    try {
        const prefixes = [
            `${USER_STATE_CACHE_PREFIX}${userId}_`,
            `${LAST_CARD_CACHE_PREFIX}${userId}`,
        ];
        const toRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && prefixes.some((p) => k.startsWith(p) || k === p)) toRemove.push(k);
        }
        toRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
        /* ignore */
    }
}