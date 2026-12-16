// src/components/simulation/constants.ts
export const CACHE_VERSION = "v1";
export const PAPERS_TTL_MS = 5 * 60 * 1000; // 5 min
export const PAPERS_HARD_STALE_MS = 60 * 60 * 1000; // 1 hr
export const PROFILE_TTL_MS = 10 * 60 * 1000; // 10 min

export const TUTOR_SIMULATION_SUBSCRIPTION = {
    price: 1999,
    duration: "2 months",
    currency: "KES",
    features: [
        "Full access to all simulation papers",
        "NCK-aligned examination format",
        "Detailed performance analytics",
        "PDF certificate generation",
        "Institutional exam creation",
        "Free job posting across our site",
        "Priority support",
    ],
} as const;

export const STUDENT_SIMULATION_SUBSCRIPTION = {
    price: 399,
    duration: "2 months",
    currency: "KES",
    features: [
        "Full access to all simulation papers",
        "NCK-aligned examination format",
        "Detailed performance analytics",
        "PDF certificate generation",
        "Proctorium Lite exam interface",
        "Progress tracking",
    ],
} as const;

export const papersCacheKey = (uid: string) => `sim-papers_${CACHE_VERSION}:${uid}`;
export const profileCacheKey = (uid: string) => `sim-profile_${CACHE_VERSION}:${uid}`;
export const answersKey = (paperId: string) => `sim-answers-${paperId}`;
export const timerKey = (paperId: string) => `sim-timer-${paperId}`;