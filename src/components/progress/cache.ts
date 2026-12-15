// src/components/progress/cache.ts

export const CACHE_DURATION = 5 * 60 * 1000;
export const MINUTES_PER_QUESTION = 1.0;
export const LOCAL_STORAGE_KEY = "study_progress_cache_v3";
export const TRIAGE_POPUP_KEY = "triage_popup_shown";

// One-time cleanup of legacy keys — runs once per page load.
if (typeof window !== "undefined") {
    try {
        localStorage.removeItem("study_progress_cache_v2");
        localStorage.removeItem("study_progress_cache");
    } catch {
        /* ignore */
    }
}

export type ProgressCachePayload = {
    subjects: any[];
    totalStarsEarned: number;
    totalTopicsInApp: number;
    hasAnyData: boolean;
};

export function saveToLocalStorage(userId: string, data: ProgressCachePayload) {
    try {
        localStorage.setItem(
            LOCAL_STORAGE_KEY,
            JSON.stringify({ userId, timestamp: Date.now(), ...data })
        );
    } catch (e) {
        console.error("Error saving to localStorage:", e);
    }
}

export function loadFromLocalStorage(userId: string) {
    try {
        const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (!stored) return null;
        const parsed = JSON.parse(stored);
        const now = Date.now();
        if (
            parsed.userId === userId &&
            now - (parsed.timestamp || 0) < CACHE_DURATION
        ) {
            return parsed;
        }
        return null;
    } catch {
        return null;
    }
}

export function triagePopupAlreadyShown(): boolean {
    try {
        return localStorage.getItem(TRIAGE_POPUP_KEY) === "true";
    } catch {
        return false;
    }
}

export function markTriagePopupShown(): void {
    try {
        localStorage.setItem(TRIAGE_POPUP_KEY, "true");
    } catch {
        /* ignore */
    }
}