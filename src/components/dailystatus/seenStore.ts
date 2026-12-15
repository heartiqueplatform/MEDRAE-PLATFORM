// src/components/dailystatus/seenStore.ts
const SEEN_KEY_PREFIX = "daily_seen_v1:";

export function loadSeenSet(userId: string): Set<number> {
    if (typeof window === "undefined" || !userId) return new Set();
    try {
        const raw = localStorage.getItem(SEEN_KEY_PREFIX + userId);
        if (!raw) return new Set();
        const arr = JSON.parse(raw);
        return new Set(Array.isArray(arr) ? arr.map(Number) : []);
    } catch {
        return new Set();
    }
}

export function saveSeenSet(userId: string, set: Set<number>): void {
    if (typeof window === "undefined" || !userId) return;
    try {
        localStorage.setItem(
            SEEN_KEY_PREFIX + userId,
            JSON.stringify(Array.from(set))
        );
    } catch {
        /* ignore quota errors */
    }
}