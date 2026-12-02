// src/pages/dashboard/tutor.session.ts
//
// Session-scoped cache for the tutor dashboard (/dashboard/tutor).
// Lives outside TutorDashboard.tsx so it survives page unmount/remount
// AND Vite module re-evaluation — the map is never part of the lazy
// route chunk, so it is never reset when the user navigates away.
//
// Scope: one entry per signed-in user. Cleared when the user changes.

// Single source of truth — these types live in `@/components/tutor`.
import type { ClassRowData, LinkedStudent } from "@/components/tutor";

// ProfileLite is only used by the tutor dashboard, so it can live here.
export type ProfileLite = {
    name: string | null;
    institution: string | null;
};

export type TutorSnapshot = {
    profile: ProfileLite | null;
    streak: number;
    bestStreak: number;
    classes: ClassRowData[];
    linked: LinkedStudent[];
    savedAt: number;
};

/** Cached state, one entry per userId. */
export const TUTOR_SNAPSHOTS = new Map<string, TutorSnapshot>();

/**
 * userIds whose tutor dashboard has completed its first boot this session.
 * Presence here means: "the skeleton is no longer needed on remount".
 */
export const TUTOR_HYDRATED = new Set<string>();