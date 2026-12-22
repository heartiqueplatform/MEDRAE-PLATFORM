// src/components/simulation/cache.ts
import {
    PAPERS_TTL_MS,
    PAPERS_HARD_STALE_MS,
    papersCacheKey,
    profileCacheKey,
    PROFILE_TTL_MS,
} from "./constants";
import type { SimulationPaper, ProfileRow, PaperStats } from "./types";

type Entry<T> = { data: T; fetchedAt: number };

function readEntry<T>(key: string, hardStaleMs: number): Entry<T> | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (
            !parsed ||
            typeof parsed !== "object" ||
            typeof parsed.fetchedAt !== "number" ||
            parsed.data === undefined
        ) {
            return null;
        }
        if (Date.now() - parsed.fetchedAt > hardStaleMs) return null;
        return parsed as Entry<T>;
    } catch {
        return null;
    }
}

function writeEntry<T>(key: string, data: T): void {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(key, JSON.stringify({ data, fetchedAt: Date.now() }));
    } catch {
        /* quota — ignore */
    }
}

export function readPapersCache(uid: string): Entry<SimulationPaper[]> | null {
    const e = readEntry<SimulationPaper[]>(papersCacheKey(uid), PAPERS_HARD_STALE_MS);
    if (!e || !Array.isArray(e.data)) return null;
    return e;
}

export function writePapersCache(uid: string, papers: SimulationPaper[]): void {
    writeEntry(papersCacheKey(uid), papers);
}

export function papersAreFresh(entry: Entry<SimulationPaper[]> | null): boolean {
    if (!entry) return false;
    return Date.now() - entry.fetchedAt < PAPERS_TTL_MS;
}

export function readProfileCache(uid: string): Entry<ProfileRow> | null {
    return readEntry<ProfileRow>(profileCacheKey(uid), PROFILE_TTL_MS * 6);
}

export function writeProfileCache(uid: string, profile: ProfileRow): void {
    writeEntry(profileCacheKey(uid), profile);
}

export function clearPaperCache(uid: string): void {
    if (typeof window === "undefined") return;
    try {
        localStorage.removeItem(papersCacheKey(uid));
    } catch {
        /* ignore */
    }
}

/* ── paper stats cache ──────────────────────────────────────── */

function papersStatsCacheKey(uid: string): string {
    return `sim_papers_stats_${uid}`;
}

export function readPapersStatsCache(
    uid: string
): Entry<Record<string, PaperStats>> | null {
    return readEntry<Record<string, PaperStats>>(
        papersStatsCacheKey(uid),
        PAPERS_HARD_STALE_MS
    );
}

export function writePapersStatsCache(
    uid: string,
    stats: Record<string, PaperStats>
): void {
    writeEntry(papersStatsCacheKey(uid), stats);
}