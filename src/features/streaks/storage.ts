// src/features/streaks/storage.ts
// Single cache for all streak data — used by every streak UI in the app.

const CACHE_KEY = "medrae_streak_cache_v1";
const LAST_SEEN_KEY = "medrae_streak_last_seen_v1";
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 min

export interface StreakSnapshot {
    current: number;
    best: number;
    lastLogin: string | null;
    ts: number;
}

export interface LastSeen {
    currentStreak: number;
    bestStreak: number;
}

export function readStreakCache(): StreakSnapshot | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (!raw) return null;
        const p = JSON.parse(raw);
        if (!p?.ts) return null;
        return p as StreakSnapshot;
    } catch { return null; }
}

export function writeStreakCache(s: StreakSnapshot): void {
    if (typeof window === "undefined") return;
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

export function isStreakCacheFresh(s: StreakSnapshot | null): boolean {
    return !!s && Date.now() - s.ts < CACHE_TTL_MS;
}

export function readLastSeen(): LastSeen | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(LAST_SEEN_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch { return null; }
}

export function writeLastSeen(l: LastSeen): void {
    if (typeof window === "undefined") return;
    try { localStorage.setItem(LAST_SEEN_KEY, JSON.stringify(l)); } catch { /* ignore */ }
}

export function clearStreakCache(): void {
    if (typeof window === "undefined") return;
    try {
        localStorage.removeItem(CACHE_KEY);
        localStorage.removeItem(LAST_SEEN_KEY);
    } catch { /* ignore */ }
}

export const STREAK_CACHE_TTL_MS = CACHE_TTL_MS;