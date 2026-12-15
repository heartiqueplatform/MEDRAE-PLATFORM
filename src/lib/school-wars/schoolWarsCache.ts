// src/lib/school-wars/schoolWarsCache.ts

import { institutions } from "@/components/forms/institutions.data";

export const CACHE_KEY = "school_wars_leaderboard_v8";
export const CURRENT_INSTITUTION_KEY = "school_wars_current_institution_v1";
export const CACHE_TTL_MS = 15 * 60 * 1000;
export const HARD_STALE_MS = 6 * 60 * 60 * 1000;

export type LeaderboardRow = {
    rank: number;
    institution: string;
    institution_label: string;
    member_count: number;
    total_attempts: number;
    school_score: number;
    top_score: number;
    last_activity: string | null;
    has_activity: boolean;
};

export type CacheEnvelope = {
    data: LeaderboardRow[];
    ts: number;
    dbRefreshedAt: number | null;
};

export function readCache(): CacheEnvelope | null {
    try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as CacheEnvelope;
        if (!Array.isArray(parsed?.data)) return null;
        if (Date.now() - parsed.ts > HARD_STALE_MS) {
            localStorage.removeItem(CACHE_KEY);
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
}

export function writeCache(data: LeaderboardRow[], dbRefreshedAt: number | null) {
    try {
        const envelope: CacheEnvelope = { data, ts: Date.now(), dbRefreshedAt };
        localStorage.setItem(CACHE_KEY, JSON.stringify(envelope));
    } catch { }
}

export function isFresh(env: CacheEnvelope | null): boolean {
    if (!env) return false;
    return Date.now() - env.ts < CACHE_TTL_MS;
}

export function readCachedInstitution(): string | null {
    try {
        const raw = localStorage.getItem(CURRENT_INSTITUTION_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as { slug?: string; ts?: number };
        if (!parsed?.slug) return null;
        if (parsed.ts && Date.now() - parsed.ts > 30 * 24 * 60 * 60 * 1000) {
            localStorage.removeItem(CURRENT_INSTITUTION_KEY);
            return null;
        }
        return parsed.slug;
    } catch {
        return null;
    }
}

export function writeCachedInstitution(slug: string | null) {
    try {
        if (!slug || slug === "other") {
            localStorage.removeItem(CURRENT_INSTITUTION_KEY);
            return;
        }
        localStorage.setItem(
            CURRENT_INSTITUTION_KEY,
            JSON.stringify({ slug, ts: Date.now() })
        );
    } catch { }
}

export function prettyLabel(slug: string, fallback: string): string {
    const found = institutions.find((i) => i.value === slug);
    return found?.label ?? fallback;
}

/* ────────────────────────────────────────────────────────────
   Students cache — per-school, per-user, cache-first.
   Schools change rarely (new signups), so a 15-min TTL is fine
   and matches the leaderboard TTL. Cache survives offline.
   ──────────────────────────────────────────────────────────── */

export type SchoolStudent = {
    userid: string;
    name: string;
    avatar_url: string | null;
    stars: number;
    avg_score: number;
    attempts: number;
};

export type StudentsCacheEnvelope = {
    data: SchoolStudent[];
    ts: number;
};

const STUDENTS_CACHE_PREFIX = "school_wars_students_v1";
const STUDENTS_TTL_MS = 15 * 60 * 1000;
const STUDENTS_HARD_STALE_MS = 24 * 60 * 60 * 1000;

export function studentsCacheKey(userId: string, institution: string): string {
    return `${STUDENTS_CACHE_PREFIX}:${userId}:${institution}`;
}

export function readStudentsCache(
    userId: string,
    institution: string
): StudentsCacheEnvelope | null {
    if (!userId || !institution) return null;
    try {
        const key = studentsCacheKey(userId, institution);
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as StudentsCacheEnvelope;
        if (!Array.isArray(parsed?.data)) return null;
        if (Date.now() - parsed.ts > STUDENTS_HARD_STALE_MS) {
            localStorage.removeItem(key);
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
}

export function writeStudentsCache(
    userId: string,
    institution: string,
    data: SchoolStudent[]
): void {
    if (!userId || !institution) return;
    try {
        const key = studentsCacheKey(userId, institution);
        const envelope: StudentsCacheEnvelope = { data, ts: Date.now() };
        localStorage.setItem(key, JSON.stringify(envelope));
    } catch { }
}

export function isStudentsCacheFresh(
    env: StudentsCacheEnvelope | null
): boolean {
    if (!env) return false;
    return Date.now() - env.ts < STUDENTS_TTL_MS;
}

// Optional janitor — call once on mount of the card to drop
// stale per-school entries for OTHER users. Safe: only removes
// keys that don't belong to the current user or are hard-stale.
export function pruneStudentsCache(currentUserId: string): void {
    if (!currentUserId) return;
    try {
        const prefix = `${STUDENTS_CACHE_PREFIX}:`;
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const key = localStorage.key(i);
            if (!key || !key.startsWith(prefix)) continue;
            // key shape: school_wars_students_v1:<userId>:<institution>
            const rest = key.slice(prefix.length);
            const sep = rest.indexOf(":");
            if (sep === -1) continue;
            const owner = rest.slice(0, sep);
            if (owner === currentUserId) continue;
            // Another user's cache on this device — drop it.
            localStorage.removeItem(key);
        }
    } catch { }
}