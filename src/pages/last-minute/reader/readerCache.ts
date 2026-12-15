// src/pages/last-minute/reader/readerCache.ts
//
// Cache layer for the Last-Minute reader (detail page).
// All keys are per-user or per-paper so cache never leaks across users.
// Each envelope: { data, ts, version }. TTL is checked with `isFresh`.
//
// TTLs:
//   static       (paper, IDs, batches, reveals)  → 1 hour
//   per-user     (entitlement, attempt, results) → 5 min
//   meta         (question likes/comments/shares) → 2 min
//   my_like      (did I like)                    → 2 min
//   comments     (question comment list)         → 1 min

import type { PaperMeta, EntitlementRow, AttemptData, Reveal, Comment } from "./readerTypes";

const VERSION = 1;
const PREFIX = "lm_reader_v1_";

export const TTL_STATIC = 60 * 60 * 1000;       // 1 hour
export const TTL_USER = 5 * 60 * 1000;          // 5 min
export const TTL_META = 2 * 60 * 1000;          // 2 min
export const TTL_COMMENTS = 60 * 1000;          // 1 min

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
        if (!parsed || parsed.version !== VERSION) return null;
        return parsed;
    } catch { return null; }
}

function writeLS<T>(key: string, data: T) {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(key, JSON.stringify({ data, ts: Date.now(), version: VERSION }));
    } catch { /* quota */ }
}

function isFresh<T>(env: Envelope<T> | null, ttlMs: number): boolean {
    return !!env && Date.now() - env.ts < ttlMs;
}

// ── paper metadata ──────────────────────────────────────────
export function readPaperCache(slug: string): { data: PaperMeta; ts: number } | null {
    const env = readLS<PaperMeta>(`${PREFIX}paper_${slug}`);
    return env ? { data: env.data, ts: env.ts } : null;
}
export function writePaperCache(slug: string, data: PaperMeta) {
    writeLS(`${PREFIX}paper_${slug}`, data);
}
export function isPaperFresh(slug: string): boolean {
    return isFresh(readLS<PaperMeta>(`${PREFIX}paper_${slug}`), TTL_STATIC);
}

// ── entitlement (per-user per-paper) ────────────────────────
const entKey = (uid: string, pid: string) => `${PREFIX}ent_${uid}_${pid}`;
export function readEntitlementCache(uid: string, pid: string): { data: EntitlementRow; ts: number } | null {
    const env = readLS<EntitlementRow>(entKey(uid, pid));
    return env ? { data: env.data, ts: env.ts } : null;
}
export function writeEntitlementCache(uid: string, pid: string, data: EntitlementRow) {
    writeLS(entKey(uid, pid), data);
}
export function isEntitlementFresh(uid: string, pid: string): boolean {
    return isFresh(readLS<EntitlementRow>(entKey(uid, pid)), TTL_USER);
}

// ── attempt (answers + completed_at) ────────────────────────
const attemptKey = (uid: string, pid: string) => `${PREFIX}attempt_${uid}_${pid}`;
export function readAttemptCache(uid: string, pid: string): { data: AttemptData; ts: number } | null {
    const env = readLS<AttemptData>(attemptKey(uid, pid));
    return env ? { data: env.data, ts: env.ts } : null;
}
export function writeAttemptCache(uid: string, pid: string, data: AttemptData) {
    writeLS(attemptKey(uid, pid), data);
}
export function isAttemptFresh(uid: string, pid: string): boolean {
    return isFresh(readLS<AttemptData>(attemptKey(uid, pid)), TTL_USER);
}
export function bustAttemptFreshness(uid: string, pid: string) {
    if (typeof window === "undefined") return;
    try {
        const raw = localStorage.getItem(attemptKey(uid, pid));
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
            parsed.ts = 0;
            localStorage.setItem(attemptKey(uid, pid), JSON.stringify(parsed));
        }
    } catch { /* */ }
}

// ── all question IDs ────────────────────────────────────────
const idsKey = (pid: string) => `${PREFIX}ids_${pid}`;
export function readIdsCache(pid: string): { data: string[]; ts: number } | null {
    const env = readLS<string[]>(idsKey(pid));
    return env ? { data: env.data, ts: env.ts } : null;
}
export function writeIdsCache(pid: string, data: string[]) {
    writeLS(idsKey(pid), data);
}
export function isIdsFresh(pid: string): boolean {
    return isFresh(readLS<string[]>(idsKey(pid)), TTL_STATIC);
}

// ── question batch ──────────────────────────────────────────
const batchKey = (pid: string, offset: number, limit: number) =>
    `${PREFIX}batch_${pid}_${offset}_${limit}`;
export function readBatchCache<T>(pid: string, offset: number, limit: number): { data: T[]; ts: number } | null {
    const env = readLS<T[]>(batchKey(pid, offset, limit));
    return env ? { data: env.data, ts: env.ts } : null;
}
export function writeBatchCache<T>(pid: string, offset: number, limit: number, data: T[]) {
    writeLS(batchKey(pid, offset, limit), data);
}
export function isBatchFresh(pid: string, offset: number, limit: number): boolean {
    return isFresh(readLS<any[]>(batchKey(pid, offset, limit)), TTL_STATIC);
}

// ── reveal (keyed by question + selected answer) ────────────
const revealKey = (qid: string, selected: string) => `${PREFIX}reveal_${qid}_${selected}`;
export function readRevealCache(qid: string, selected: string): { data: Reveal; ts: number } | null {
    const env = readLS<Reveal>(revealKey(qid, selected));
    return env ? { data: env.data, ts: env.ts } : null;
}
export function writeRevealCache(qid: string, selected: string, data: Reveal) {
    writeLS(revealKey(qid, selected), data);
}
export function isRevealFresh(qid: string, selected: string): boolean {
    return isFresh(readLS<Reveal>(revealKey(qid, selected)), TTL_STATIC);
}

// ── question meta (likes/comments/shares) ───────────────────
const metaKey = (qid: string) => `${PREFIX}meta_${qid}`;
export function readMetaCache(qid: string): { data: { likes_count: number; comments_count: number; shares_count: number }; ts: number } | null {
    const env = readLS<{ likes_count: number; comments_count: number; shares_count: number }>(metaKey(qid));
    return env ? { data: env.data, ts: env.ts } : null;
}
export function writeMetaCache(qid: string, data: { likes_count: number; comments_count: number; shares_count: number }) {
    writeLS(metaKey(qid), data);
}
export function isMetaFresh(qid: string): boolean {
    return isFresh(readLS<any>(metaKey(qid)), TTL_META);
}

// ── my like ─────────────────────────────────────────────────
const myLikeKey = (qid: string) => `${PREFIX}mylike_${qid}`;
export function readMyLikeCache(qid: string): { data: boolean; ts: number } | null {
    const env = readLS<boolean>(myLikeKey(qid));
    return env ? { data: env.data, ts: env.ts } : null;
}
export function writeMyLikeCache(qid: string, data: boolean) {
    writeLS(myLikeKey(qid), data);
}
export function isMyLikeFresh(qid: string): boolean {
    return isFresh(readLS<boolean>(myLikeKey(qid)), TTL_META);
}

// ── comments ────────────────────────────────────────────────
const commentsKey = (qid: string) => `${PREFIX}comments_${qid}`;
export function readCommentsCache(qid: string): { data: Comment[]; ts: number } | null {
    const env = readLS<Comment[]>(commentsKey(qid));
    return env ? { data: env.data, ts: env.ts } : null;
}
export function writeCommentsCache(qid: string, data: Comment[]) {
    writeLS(commentsKey(qid), data);
}
export function isCommentsFresh(qid: string): boolean {
    return isFresh(readLS<Comment[]>(commentsKey(qid)), TTL_COMMENTS);
}

// ── result (completed summary) ──────────────────────────────
const resultKey = (uid: string, pid: string) => `${PREFIX}result_${uid}_${pid}`;
export function readResultCache(uid: string, pid: string): { data: any; ts: number } | null {
    const env = readLS<any>(resultKey(uid, pid));
    return env ? { data: env.data, ts: env.ts } : null;
}
export function writeResultCache(uid: string, pid: string, data: any) {
    writeLS(resultKey(uid, pid), data);
}
export function isResultFresh(uid: string, pid: string): boolean {
    return isFresh(readLS<any>(resultKey(uid, pid)), TTL_USER);
}

// ── bulk clear (on retake, reset, etc.) ─────────────────────
export function clearReaderCache(uid: string, pid: string) {
    if (typeof window === "undefined") return;
    try {
        const keys: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (!k || !k.startsWith(PREFIX)) continue;
            if (k.includes(`_${uid}_${pid}`) || k.endsWith(`_${pid}`)) {
                keys.push(k);
            }
        }
        keys.forEach((k) => localStorage.removeItem(k));
    } catch { /* */ }
}