import { PROFILE_CACHE_KEY, LEGACY_PROFILE_KEY } from "./constants";
import type { Profile } from "./types";

export function readCachedProfile(): Profile | null {
    try {
        const raw = localStorage.getItem(PROFILE_CACHE_KEY);
        if (raw) return JSON.parse(raw).data;
    } catch { /* ignore */ }
    try {
        const legacy = localStorage.getItem(LEGACY_PROFILE_KEY);
        if (legacy) return JSON.parse(legacy);
    } catch { /* ignore */ }
    return null;
}

export function writeCachedProfile(data: Profile): void {
    try {
        localStorage.setItem(
            PROFILE_CACHE_KEY,
            JSON.stringify({ data, timestamp: Date.now() })
        );
    } catch { /* ignore */ }
}

export function writeLegacyProfile(data: Profile): void {
    try { localStorage.setItem(LEGACY_PROFILE_KEY, JSON.stringify(data)); } catch { /* ignore */ }
}