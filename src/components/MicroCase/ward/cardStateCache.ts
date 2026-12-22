// src/components/ward/cardStateCache.ts

const STATE_CACHE_PREFIX = "ward_case_state_v1_";
const STATE_TTL_MS = 5 * 60 * 1000;

export interface CachedState {
    liked: boolean;
    bookmarked: boolean;
    endorsed: boolean;
    ts: number;
}

export function stateKey(userId: string, caseId: string): string {
    return `${STATE_CACHE_PREFIX}${userId}_${caseId}`;
}

export function readCachedState(userId: string, caseId: string): CachedState | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(stateKey(userId, caseId));
        if (!raw) return null;
        const parsed = JSON.parse(raw) as CachedState;
        if (Date.now() - (parsed.ts ?? 0) > STATE_TTL_MS) return null;
        return parsed;
    } catch {
        return null;
    }
}

export function writeCachedState(
    userId: string,
    caseId: string,
    state: Omit<CachedState, "ts">
): void {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(
            stateKey(userId, caseId),
            JSON.stringify({ ...state, ts: Date.now() })
        );
    } catch {
        /* quota */
    }
}

export function clearStateCacheForUser(userId: string): void {
    try {
        const prefix = `${STATE_CACHE_PREFIX}${userId}_`;
        const toRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith(prefix)) toRemove.push(k);
        }
        toRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
        /* ignore */
    }
}