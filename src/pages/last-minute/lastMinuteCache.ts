// src/pages/last-minute/lastMinuteCache.ts
//
// Cache layer for the Last-Minute home page.
// Three separate envelopes with independent TTLs:
//   - papers    (global)  — 5 min   — the lm_papers listing
//   - userState (per user) — 2 min   — the lm_user_state view map
//   - tokens    (per user) — 2 min   — profiles.tokens
//
// Each envelope: { data, ts, version }
// `isFresh(envelope, ttl)` is the ONLY TTL check. No second threshold.

import type { Paper, UserState } from "./lastMinuteTypes";

const CACHE_VERSION = 1;
const KEY_PREFIX = "lm_home_v1_";

export const PAPERS_TTL_MS = 5 * 60 * 1000;       // 5 min
export const USER_STATE_TTL_MS = 2 * 60 * 1000;   // 2 min
export const TOKENS_TTL_MS = 2 * 60 * 1000;       // 2 min

const PAPERS_KEY = `${KEY_PREFIX}papers`;
const userStateKey = (uid: string) => `${KEY_PREFIX}userstate_${uid}`;
const tokensKey = (uid: string) => `${KEY_PREFIX}tokens_${uid}`;

interface Envelope<T> {
    data: T;
    ts: number;
    version: number;
}

function readLS<T>(key: string): Envelope<T> | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Envelope<T>;
        if (!parsed || parsed.version !== CACHE_VERSION) return null;
        return parsed;
    } catch {
        return null;
    }
}

function writeLS<T>(key: string, data: T) {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(
            key,
            JSON.stringify({ data, ts: Date.now(), version: CACHE_VERSION })
        );
    } catch { /* quota — ignore */ }
}

function isFresh(env: Envelope<any> | null, ttlMs: number): boolean {
    return !!env && Date.now() - env.ts < ttlMs;
}

// ── papers ──────────────────────────────────────────────────
export function readPapersCache(): { data: Paper[]; ts: number } | null {
    const env = readLS<Paper[]>(PAPERS_KEY);
    if (!env) return null;
    return { data: env.data, ts: env.ts };
}

export function writePapersCache(papers: Paper[]) {
    writeLS(PAPERS_KEY, papers);
}

export function isPapersFresh(): boolean {
    return isFresh(readLS<Paper[]>(PAPERS_KEY), PAPERS_TTL_MS);
}

// Force the next papers fetch to re-run (used after rate/bookmark/share/open).
export function bustPapersFreshness() {
    if (typeof window === "undefined") return;
    try {
        const raw = localStorage.getItem(PAPERS_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
            parsed.ts = 0;
            localStorage.setItem(PAPERS_KEY, JSON.stringify(parsed));
        }
    } catch { /* */ }
}

// ── user state ──────────────────────────────────────────────
export function readUserStateCache(uid: string): { data: UserState[]; ts: number } | null {
    const env = readLS<UserState[]>(userStateKey(uid));
    if (!env) return null;
    return { data: env.data, ts: env.ts };
}

export function writeUserStateCache(uid: string, state: UserState[]) {
    writeLS(userStateKey(uid), state);
}

export function isUserStateFresh(uid: string): boolean {
    return isFresh(readLS<UserState[]>(userStateKey(uid)), USER_STATE_TTL_MS);
}

// ── tokens ──────────────────────────────────────────────────
export function readTokensCache(uid: string): { data: number; ts: number } | null {
    const env = readLS<number>(tokensKey(uid));
    if (!env) return null;
    return { data: env.data, ts: env.ts };
}

export function writeTokensCache(uid: string, tokens: number) {
    writeLS(tokensKey(uid), tokens);
}

export function isTokensFresh(uid: string): boolean {
    return isFresh(readLS<number>(tokensKey(uid)), TOKENS_TTL_MS);
}

// ── bulk clear (used on logout / user switch) ───────────────
export function clearLastMinuteCache() {
    if (typeof window === "undefined") return;
    try {
        const keys: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith(KEY_PREFIX)) keys.push(k);
        }
        keys.forEach((k) => localStorage.removeItem(k));
    } catch { /* */ }
}