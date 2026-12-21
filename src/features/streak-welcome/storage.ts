import {
    MESSAGES_CACHE_KEY,
    MESSAGES_CACHE_TTL_MS,
    REPLIES_CACHE_KEY,
    REPLIES_CACHE_TTL_MS,
    STREAK_CACHE_KEY,
    BEST_STREAK_CACHE_KEY,
    REFERRAL_CACHE_KEY,
    REFERRAL_TTL_MS,
    QUEUED_POSTS_KEY,
    QUEUED_REPLIES_KEY,
    QUEUED_LIKES_KEY,
} from "./constants";
import type { StudentMessage, MessageReply, QueuedPost, QueuedReply, QueuedLike } from "./types";
import type { ReferralStats } from "@/lib/referrals";

export const safeGetItem = (key: string): string | null => {
    try { return localStorage.getItem(key); } catch { return null; }
};
export const safeSetItem = (key: string, value: string): void => {
    try { localStorage.setItem(key, value); } catch { /* ignore */ }
};
export const todayStr = () => new Date().toISOString().split("T")[0];

// ─── Messages cache ───
export const readCachedMessages = (): StudentMessage[] | null => {
    try {
        const raw = safeGetItem(MESSAGES_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.data)) return null;
        if (Date.now() - (parsed.ts || 0) > MESSAGES_CACHE_TTL_MS) return null;
        if (parsed.data.length === 0) return null;
        return parsed.data as StudentMessage[];
    } catch { return null; }
};
export const writeCachedMessages = (msgs: StudentMessage[]) => {
    if (!msgs || msgs.length === 0) return;
    safeSetItem(MESSAGES_CACHE_KEY, JSON.stringify({ data: msgs, ts: Date.now() }));
};

// ─── Replies cache — keyed per message_id ───
type RepliesCache = { ts: number; data: Record<string, MessageReply[]> };

const readRepliesAll = (): RepliesCache | null => {
    try {
        const raw = safeGetItem(REPLIES_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object") return null;
        if (Date.now() - (parsed.ts || 0) > REPLIES_CACHE_TTL_MS) return null;
        return parsed as RepliesCache;
    } catch { return null; }
};

export const readCachedReplies = (messageId: string): MessageReply[] | null => {
    const all = readRepliesAll();
    if (!all) return null;
    const list = all.data?.[messageId];
    return Array.isArray(list) && list.length > 0 ? list : null;
};

export const writeCachedReplies = (messageId: string, replies: MessageReply[]) => {
    const all = readRepliesAll() ?? { ts: Date.now(), data: {} };
    all.data[messageId] = replies;
    all.ts = Date.now();
    safeSetItem(REPLIES_CACHE_KEY, JSON.stringify(all));
};

// ─── Referral cache ───
export interface ReferralCache {
    code: string | null;
    stats: ReferralStats | null;
    ts: number;
}
export const readCachedReferral = (): ReferralCache | null => {
    try {
        const raw = safeGetItem(REFERRAL_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as ReferralCache;
        if (Date.now() - (parsed.ts || 0) > REFERRAL_TTL_MS) return null;
        return parsed;
    } catch { return null; }
};
export const writeCachedReferral = (code: string | null, stats: ReferralStats | null) => {
    safeSetItem(REFERRAL_CACHE_KEY, JSON.stringify({ code, stats, ts: Date.now() }));
};

// ─── Queues ───
export const readQueuedPosts = (): QueuedPost[] => {
    try {
        const raw = safeGetItem(QUEUED_POSTS_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
};
export const writeQueuedPosts = (queue: QueuedPost[]) => {
    safeSetItem(QUEUED_POSTS_KEY, JSON.stringify(queue));
};

export const readQueuedReplies = (): QueuedReply[] => {
    try {
        const raw = safeGetItem(QUEUED_REPLIES_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
};
export const writeQueuedReplies = (queue: QueuedReply[]) => {
    safeSetItem(QUEUED_REPLIES_KEY, JSON.stringify(queue));
};

export const readQueuedLikes = (): QueuedLike[] => {
    try {
        const raw = safeGetItem(QUEUED_LIKES_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
};
export const writeQueuedLikes = (queue: QueuedLike[]) => {
    safeSetItem(QUEUED_LIKES_KEY, JSON.stringify(queue));
};

// ─── Streak (per-user scoped) ───
const streakKeyFor = (userId?: string | null) =>
    userId ? `${STREAK_CACHE_KEY}:${userId}` : STREAK_CACHE_KEY;
const bestKeyFor = (userId?: string | null) =>
    userId ? `${BEST_STREAK_CACHE_KEY}:${userId}` : BEST_STREAK_CACHE_KEY;

export const readCachedStreak = (userId?: string | null): { streakValue: number; ts: number } | null => {
    try {
        const raw = safeGetItem(streakKeyFor(userId));
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (typeof parsed?.streakValue !== "number") return null;
        return { streakValue: parsed.streakValue, ts: parsed.ts ?? 0 };
    } catch { return null; }
};

export const readCachedBest = (userId?: string | null): { bestValue: number; ts: number } | null => {
    try {
        const raw = safeGetItem(bestKeyFor(userId));
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (typeof parsed?.bestValue !== "number") return null;
        return { bestValue: parsed.bestValue, ts: parsed.ts ?? 0 };
    } catch { return null; }
};

export const saveStreakToCache = (
    streakValue: number,
    bestValue?: number,
    userId?: string | null,
) => {
    safeSetItem(
        streakKeyFor(userId),
        JSON.stringify({ streakValue, date: todayStr(), ts: Date.now() }),
    );
    if (typeof bestValue === "number") {
        safeSetItem(
            bestKeyFor(userId),
            JSON.stringify({ bestValue, date: todayStr(), ts: Date.now() }),
        );
    }
};

// One-time cleanup of the old unscoped keys
export const clearLegacyStreakCache = () => {
    try {
        localStorage.removeItem(STREAK_CACHE_KEY);
        localStorage.removeItem(BEST_STREAK_CACHE_KEY);
    } catch { /* ignore */ }
};