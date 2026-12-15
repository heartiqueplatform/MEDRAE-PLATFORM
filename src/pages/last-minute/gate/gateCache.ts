// src/pages/last-minute/gate/gateCache.ts
//
// Cache layer for the Last-Minute gate/purchase page.
// Four envelopes with independent TTLs:
//   - paper      (per slug)           — 1 hour
//   - access     (per user + paper)   — 5 min
//   - userstate  (per user + paper)   — 5 min  (bookmark + rating)
//   - profile    (per user)           — 2 min  (tokens + phone)
//
// Each envelope: { data, ts }. `isFresh` is the only TTL check.

import type { Paper, Access } from "./gateTypes";

const PREFIX = "lm_gate_v1_";

export const PAPER_TTL_MS = 60 * 60 * 1000;    // 1 hour
export const ACCESS_TTL_MS = 5 * 60 * 1000;    // 5 min
export const USERSTATE_TTL_MS = 5 * 60 * 1000; // 5 min
export const PROFILE_TTL_MS = 2 * 60 * 1000;   // 2 min

interface Envelope<T> { data: T; ts: number; }

function readLS<T>(key: string): Envelope<T> | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        return JSON.parse(raw) as Envelope<T>;
    } catch { return null; }
}

function writeLS<T>(key: string, data: T) {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(key, JSON.stringify({ data, ts: Date.now() }));
    } catch { /* quota */ }
}

function isFresh<T>(env: Envelope<T> | null, ttlMs: number): boolean {
    return !!env && Date.now() - env.ts < ttlMs;
}

function bust(key: string) {
    if (typeof window === "undefined") return;
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
            parsed.ts = 0;
            localStorage.setItem(key, JSON.stringify(parsed));
        }
    } catch { /* */ }
}

const paperKey = (slug: string) => `${PREFIX}paper_${slug}`;
const accessKey = (uid: string, pid: string) => `${PREFIX}access_${uid}_${pid}`;
const userStateKey = (uid: string, pid: string) => `${PREFIX}userstate_${uid}_${pid}`;
const profileKey = (uid: string) => `${PREFIX}profile_${uid}`;

// ── paper ───────────────────────────────────────────────────
export function readPaperCache(slug: string): Paper | null {
    const env = readLS<Paper>(paperKey(slug));
    return env ? env.data : null;
}
export function writePaperCache(slug: string, data: Paper) { writeLS(paperKey(slug), data); }
export function isPaperFresh(slug: string): boolean {
    return isFresh(readLS<Paper>(paperKey(slug)), PAPER_TTL_MS);
}

// ── access ──────────────────────────────────────────────────
export function readAccessCache(uid: string, pid: string): Access | undefined {
    const env = readLS<Access>(accessKey(uid, pid));
    return env ? env.data : undefined;
}
export function writeAccessCache(uid: string, pid: string, data: Access) {
    writeLS(accessKey(uid, pid), data);
}
export function isAccessFresh(uid: string, pid: string): boolean {
    return isFresh(readLS<Access>(accessKey(uid, pid)), ACCESS_TTL_MS);
}
export function bustAccessFreshness(uid: string, pid: string) {
    bust(accessKey(uid, pid));
}

// ── user state (bookmark + rating) ──────────────────────────
export function readUserStateCache(uid: string, pid: string): { bookmarked: boolean; rating: number } | null {
    const env = readLS<{ bookmarked: boolean; rating: number }>(userStateKey(uid, pid));
    return env ? env.data : null;
}
export function writeUserStateCache(uid: string, pid: string, data: { bookmarked: boolean; rating: number }) {
    writeLS(userStateKey(uid, pid), data);
}
export function isUserStateFresh(uid: string, pid: string): boolean {
    return isFresh(readLS<any>(userStateKey(uid, pid)), USERSTATE_TTL_MS);
}

// ── profile (tokens + phone) ────────────────────────────────
export function readProfileCache(uid: string): { tokens: number; phone: string } | null {
    const env = readLS<{ tokens: number; phone: string }>(profileKey(uid));
    return env ? env.data : null;
}
export function writeProfileCache(uid: string, data: { tokens: number; phone: string }) {
    writeLS(profileKey(uid), data);
}
export function isProfileFresh(uid: string): boolean {
    return isFresh(readLS<any>(profileKey(uid)), PROFILE_TTL_MS);
}
export function bustProfileFreshness(uid: string) {
    bust(profileKey(uid));
}

// ── bulk clear for a paper ──────────────────────────────────
export function clearGateCache(uid: string, pid: string) {
    if (typeof window === "undefined") return;
    try {
        const keys: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (!k || !k.startsWith(PREFIX)) continue;
            if (k.includes(`_${uid}_${pid}`)) keys.push(k);
        }
        keys.forEach((k) => localStorage.removeItem(k));
    } catch { /* */ }
}