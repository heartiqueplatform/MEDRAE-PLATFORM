import { CACHE_DURATION, type AttemptSnapshot, type TriviaQuestion } from "./types";

const readJson = <T,>(key: string): T | null => {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        return JSON.parse(raw).data as T;
    } catch {
        return null;
    }
};

const writeJson = <T,>(key: string, data: T): void => {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(key, JSON.stringify({ data, timestamp: Date.now() }));
    } catch {
        /* quota exceeded — non-fatal */
    }
};

export const readCacheAny = readJson;
export const writeCache = writeJson;

export const isCacheFresh = (key: string): boolean => {
    if (typeof window === "undefined") return false;
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return false;
        const parsed = JSON.parse(raw);
        return Date.now() - (parsed.timestamp ?? 0) < CACHE_DURATION;
    } catch {
        return false;
    }
};

// ── Questions cache ──────────────────────────────────────────
const QUESTIONS_CACHE_KEY = (date: string) => `trivia_questions_${date}`;

export const readQuestionsCache = (date: string): TriviaQuestion[] | null => {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(QUESTIONS_CACHE_KEY(date));
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.data) && parsed.data.length > 0) {
            return parsed.data as TriviaQuestion[];
        }
        return null;
    } catch {
        return null;
    }
};

export const writeQuestionsCache = (date: string, questions: TriviaQuestion[]) => {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(
            QUESTIONS_CACHE_KEY(date),
            JSON.stringify({ data: questions, timestamp: Date.now() })
        );
    } catch {
        /* quota exceeded — non-fatal */
    }
};

// ── Attempt cache ────────────────────────────────────────────
const ATTEMPT_CACHE_KEY = (date: string) => `trivia_attempt_${date}`;

export const readAttemptCache = (date: string): AttemptSnapshot | null => {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(ATTEMPT_CACHE_KEY(date));
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (
            parsed &&
            typeof parsed.correct_answers === "number" &&
            typeof parsed.total_questions === "number"
        ) {
            return {
                correct_answers: parsed.correct_answers,
                total_questions: parsed.total_questions,
                time_used: typeof parsed.time_used === "number" ? parsed.time_used : 0,
            };
        }
        return null;
    } catch {
        return null;
    }
};

export const writeAttemptCache = (date: string, snapshot: AttemptSnapshot) => {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(
            ATTEMPT_CACHE_KEY(date),
            JSON.stringify({ ...snapshot, timestamp: Date.now() })
        );
    } catch {
        /* quota exceeded — non-fatal */
    }
};

// ── Reactions cache ──────────────────────────────────────────
const REACTIONS_CACHE_KEY = (date: string) => `trivia_reactions_${date}`;

export const readReactionsCache = (date: string): {
    counts: Record<string, { like: number; fire: number; clap: number }>;
    mine: Record<string, string[]>;
} | null => {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(REACTIONS_CACHE_KEY(date));
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (
            parsed &&
            typeof parsed.counts === "object" &&
            typeof parsed.mine === "object"
        ) {
            return { counts: parsed.counts, mine: parsed.mine };
        }
        return null;
    } catch {
        return null;
    }
};

export const writeReactionsCache = (
    date: string,
    counts: Record<string, { like: number; fire: number; clap: number }>,
    mine: Record<string, string[]>
) => {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(
            REACTIONS_CACHE_KEY(date),
            JSON.stringify({ counts, mine, timestamp: Date.now() })
        );
    } catch {
        /* quota exceeded — non-fatal */
    }
};

// ── Cache janitor — removes yesterday's keys ─────────────────
export const cleanOldTriviaCache = (todayKey: string) => {
    if (typeof window === "undefined") return;
    for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (
            key &&
            (key.startsWith("trivia_top_") ||
                key.startsWith("trivia_reactions_") ||
                key.startsWith("trivia_attempt_") ||
                key.startsWith("trivia_questions_")) &&
            !key.includes(todayKey)
        ) {
            localStorage.removeItem(key);
        }
    }
};