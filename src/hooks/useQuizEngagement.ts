import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/context/AuthProvider";

export interface QuizStats {
    startCount: number;
    completeCount: number;
    uniqueStudents: number;
    bookmarkCount: number;
    shareCount: number;
    ratingAvg: number;
    ratingCount: number;
    votesEasy: number;
    votesOk: number;
    votesHard: number;
    recentStarts24h: number;
}

export interface QuizUserState {
    bookmarked: boolean;
    rating: number | null;
    difficultyVote: "easy" | "ok" | "hard" | null;
    startedAt: string | null;
    completedAt: string | null;
}

export type ReactionType = "like" | "fire" | "love";

export interface QuizReactions {
    likeCount: number;
    fireCount: number;
    loveCount: number;
    myReaction: ReactionType | null;
}

const EMPTY_REACTIONS: QuizReactions = Object.freeze({
    likeCount: 0, fireCount: 0, loveCount: 0, myReaction: null,
});
const EMPTY_STATS: QuizStats = Object.freeze({
    startCount: 0, completeCount: 0, uniqueStudents: 0,
    bookmarkCount: 0, shareCount: 0,
    ratingAvg: 0, ratingCount: 0,
    votesEasy: 0, votesOk: 0, votesHard: 0,
    recentStarts24h: 0,
});
const EMPTY_STATE: QuizUserState = Object.freeze({
    bookmarked: false, rating: null, difficultyVote: null,
    startedAt: null, completedAt: null,
});

// ── cache config ──
const STATS_CACHE_KEY = "quiz_engagement_stats_v1";
const REACTIONS_COUNT_CACHE_KEY = "quiz_engagement_reactions_v1";
const USER_STATE_CACHE_PREFIX = "quiz_engagement_user_v1_";
const ENGAGEMENT_TTL_MS = 5 * 60 * 1000;
const PERSIST_DEBOUNCE_MS = 500;
const REACTION_CHUNK_SIZE = 5;

const STATS_COLUMNS =
    "quiz_id,start_count,complete_count,unique_students,bookmark_count,share_count,rating_avg,rating_count,votes_easy,votes_ok,votes_hard,recent_starts_24h";
const USER_STATE_COLUMNS =
    "quiz_id,bookmarked,rating,difficulty_vote,started_at,completed_at";

const sessionId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `sess-${Date.now()}-${Math.random().toString(36).slice(2)}`;

// ── module-level in-flight dedupe (shared across hook instances) ──
const globalInFlightStats = new Map<string, Promise<void>>();
const globalInFlightState = new Map<string, Promise<void>>();
const globalInFlightReactions = new Map<string, Promise<void>>();

// ── equality ──
function eqStats(a: QuizStats, b: QuizStats): boolean {
    return (
        a.startCount === b.startCount &&
        a.completeCount === b.completeCount &&
        a.uniqueStudents === b.uniqueStudents &&
        a.bookmarkCount === b.bookmarkCount &&
        a.shareCount === b.shareCount &&
        a.ratingAvg === b.ratingAvg &&
        a.ratingCount === b.ratingCount &&
        a.votesEasy === b.votesEasy &&
        a.votesOk === b.votesOk &&
        a.votesHard === b.votesHard &&
        a.recentStarts24h === b.recentStarts24h
    );
}
function eqState(a: QuizUserState, b: QuizUserState): boolean {
    return (
        a.bookmarked === b.bookmarked &&
        a.rating === b.rating &&
        a.difficultyVote === b.difficultyVote &&
        a.startedAt === b.startedAt &&
        a.completedAt === b.completedAt
    );
}
function eqReactions(a: QuizReactions, b: QuizReactions): boolean {
    return (
        a.likeCount === b.likeCount &&
        a.fireCount === b.fireCount &&
        a.loveCount === b.loveCount &&
        a.myReaction === b.myReaction
    );
}

// ── cache I/O ──
function isOffline(): boolean {
    return typeof navigator !== "undefined" && navigator.onLine === false;
}

interface CacheEnvelope<T> { map: Record<string, T>; ts: number; }

function readEnvelope<T>(key: string): { map: Map<string, T>; ts: number } | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as CacheEnvelope<T>;
        if (!parsed || typeof parsed !== "object" || !parsed.map) return null;
        return { map: new Map(Object.entries(parsed.map)), ts: parsed.ts ?? 0 };
    } catch { return null; }
}

function writeEnvelope<T>(key: string, map: Map<string, T>) {
    if (typeof window === "undefined") return;
    try {
        const obj: Record<string, T> = {};
        for (const [k, v] of map) obj[k] = v;
        localStorage.setItem(key, JSON.stringify({ map: obj, ts: Date.now() }));
    } catch { /* quota — ignore */ }
}

function isFresh(ts: number): boolean {
    return Date.now() - ts < ENGAGEMENT_TTL_MS;
}

// ── row mappers ──
function mapStatsRow(s: any): QuizStats {
    return {
        startCount: Number(s.start_count ?? 0),
        completeCount: Number(s.complete_count ?? 0),
        uniqueStudents: Number(s.unique_students ?? 0),
        bookmarkCount: Number(s.bookmark_count ?? 0),
        shareCount: Number(s.share_count ?? 0),
        ratingAvg: Number(s.rating_avg ?? 0),
        ratingCount: Number(s.rating_count ?? 0),
        votesEasy: Number(s.votes_easy ?? 0),
        votesOk: Number(s.votes_ok ?? 0),
        votesHard: Number(s.votes_hard ?? 0),
        recentStarts24h: Number(s.recent_starts_24h ?? 0),
    };
}
function mapStateRow(s: any): QuizUserState {
    return {
        bookmarked: !!s.bookmarked,
        rating: s.rating ?? null,
        difficultyVote: s.difficulty_vote ?? null,
        startedAt: s.started_at ?? null,
        completedAt: s.completed_at ?? null,
    };
}
function mapReactionsRow(r: any): QuizReactions {
    return {
        likeCount: Number(r.like_count ?? 0),
        fireCount: Number(r.fire_count ?? 0),
        loveCount: Number(r.love_count ?? 0),
        myReaction: (r.my_reaction as ReactionType) ?? null,
    };
}

export function useQuizEngagement() {
    const { user } = useAuth();
    const userId = user?.id ?? null;

    const [stats, setStats] = useState<Map<string, QuizStats>>(new Map());
    const [userState, setUserState] = useState<Map<string, QuizUserState>>(new Map());
    const [reactions, setReactions] = useState<Map<string, QuizReactions>>(new Map());

    const statsRef = useRef(stats);
    const stateRef = useRef(userState);
    const reactionsRef = useRef(reactions);

    // Hydrated sets — seeded from FRESH cache only.
    const hydratedStatsRef = useRef<Set<string>>(new Set());
    const hydratedStateRef = useRef<Set<string>>(new Set());
    const hydratedReactionsRef = useRef<Set<string>>(new Set());

    const isMounted = useRef(true);
    useEffect(() => {
        isMounted.current = true;
        return () => { isMounted.current = false; };
    }, []);

    // Sync refs — no version state (removed: caused double render).
    useEffect(() => {
        statsRef.current = stats;
        stateRef.current = userState;
        reactionsRef.current = reactions;
    }, [stats, userState, reactions]);

    const writeStats = useCallback((id: string, next: QuizStats) => {
        setStats((prev) => {
            const cur = prev.get(id);
            if (cur && eqStats(cur, next)) return prev;
            const map = new Map(prev); map.set(id, next); return map;
        });
    }, []);
    const writeState = useCallback((id: string, next: QuizUserState) => {
        setUserState((prev) => {
            const cur = prev.get(id);
            if (cur && eqState(cur, next)) return prev;
            const map = new Map(prev); map.set(id, next); return map;
        });
    }, []);
    const writeReactions = useCallback((id: string, next: QuizReactions) => {
        setReactions((prev) => {
            const cur = prev.get(id);
            if (cur && eqReactions(cur, next)) return prev;
            const map = new Map(prev); map.set(id, next); return map;
        });
    }, []);

    // ── Hydrate from cache on mount. Fresh cache → seed hydrated sets so
    //    hydrateX becomes a no-op (no network). Stale cache → display it but
    //    leave hydrated sets empty so hydrateX refetches in background.
    useEffect(() => {
        if (typeof window === "undefined") return;

        const cachedStats = readEnvelope<QuizStats>(STATS_CACHE_KEY);
        if (cachedStats) {
            setStats(cachedStats.map);
            if (isFresh(cachedStats.ts)) {
                for (const id of cachedStats.map.keys()) hydratedStatsRef.current.add(id);
            }
        }

        const cachedReactions = readEnvelope<QuizReactions>(REACTIONS_COUNT_CACHE_KEY);
        if (cachedReactions) {
            setReactions((prev) => {
                const next = new Map(prev);
                for (const [id, r] of cachedReactions.map) {
                    const cur = next.get(id);
                    next.set(id, {
                        likeCount: r.likeCount, fireCount: r.fireCount, loveCount: r.loveCount,
                        myReaction: cur?.myReaction ?? null,
                    });
                }
                return next;
            });
            if (isFresh(cachedReactions.ts)) {
                for (const id of cachedReactions.map.keys()) hydratedReactionsRef.current.add(id);
            }
        }

        if (userId) {
            const key = USER_STATE_CACHE_PREFIX + userId;
            const cachedUser = readEnvelope<QuizUserState>(key);
            if (cachedUser) {
                setUserState(cachedUser.map);
                if (isFresh(cachedUser.ts)) {
                    for (const id of cachedUser.map.keys()) hydratedStateRef.current.add(id);
                }
            }
            const cachedMyRx = readEnvelope<{ myReaction: ReactionType | null }>(key + "_rx");
            if (cachedMyRx) {
                setReactions((prev) => {
                    const next = new Map(prev);
                    for (const [id, v] of cachedMyRx.map) {
                        const cur = next.get(id) ?? EMPTY_REACTIONS;
                        next.set(id, { ...cur, myReaction: v.myReaction });
                    }
                    return next;
                });
            }
        }
    }, [userId]);

    // ── Debounced persistence — one write per burst, not one per change ──
    const persistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => {
        if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
        persistTimerRef.current = setTimeout(() => {
            if (stats.size > 0) writeEnvelope(STATS_CACHE_KEY, stats);
            if (reactions.size > 0) {
                const counts = new Map<string, QuizReactions>();
                for (const [id, r] of reactions) counts.set(id, { ...r, myReaction: null });
                writeEnvelope(REACTIONS_COUNT_CACHE_KEY, counts);
                if (userId) {
                    const key = USER_STATE_CACHE_PREFIX + userId + "_rx";
                    const mine = new Map<string, { myReaction: ReactionType | null }>();
                    for (const [id, r] of reactions) if (r.myReaction !== null) mine.set(id, { myReaction: r.myReaction });
                    writeEnvelope(key, mine);
                }
            }
            if (userId && userState.size > 0) {
                writeEnvelope(USER_STATE_CACHE_PREFIX + userId, userState);
            }
        }, PERSIST_DEBOUNCE_MS);
        return () => {
            if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
        };
    }, [stats, userState, reactions, userId]);

    // ── hydrateStats ──
    const hydrateStats = useCallback(async (quizIds: string[]) => {
        if (quizIds.length === 0) return;
        const newIds = quizIds.filter(
            (id) => !hydratedStatsRef.current.has(id) && !globalInFlightStats.has(id)
        );
        if (newIds.length === 0) return;

        if (isOffline()) {
            // Don't mark hydrated on offline — let them retry when online.
            return;
        }

        const promises = newIds.map((id) => {
            const existing = globalInFlightStats.get(id);
            if (existing) return existing;
            const p = (async () => {
                try {
                    const { data, error } = await supabase
                        .from("quiz_stats")
                        .select(STATS_COLUMNS)
                        .eq("quiz_id", id);
                    if (error) { console.error("hydrateStats:", error); return; }
                    hydratedStatsRef.current.add(id); // only on success
                    if (!isMounted.current) return;
                    const row = (data ?? [])[0];
                    if (!row) return;
                    const server = mapStatsRow(row);
                    const cur = statsRef.current.get(id);
                    if (cur && eqStats(cur, server)) return;
                    writeStats(id, server);
                } finally {
                    globalInFlightStats.delete(id);
                }
            })();
            globalInFlightStats.set(id, p);
            return p;
        });

        await Promise.all(promises);
    }, [writeStats]);

    // ── hydrateUserState ──
    const hydrateUserState = useCallback(async (quizIds: string[]) => {
        if (quizIds.length === 0) return;
        if (!userId) return;
        const newIds = quizIds.filter(
            (id) => !hydratedStateRef.current.has(id) && !globalInFlightState.has(id)
        );
        if (newIds.length === 0) return;

        if (isOffline()) return;

        const { data, error } = await supabase
            .from("quiz_user_state")
            .select(USER_STATE_COLUMNS)
            .eq("user_id", userId)
            .in("quiz_id", newIds);

        if (error) { console.error("hydrateUserState:", error); return; }

        // Only mark hydrated on success, after the query resolved.
        newIds.forEach((id) => hydratedStateRef.current.add(id));

        if (!isMounted.current) return;
        setUserState((prev) => {
            let mutated = false;
            const next = new Map(prev);
            for (const s of (data ?? []) as any[]) {
                if (globalInFlightState.has(s.quiz_id)) continue;
                const server = mapStateRow(s);
                const cur = next.get(s.quiz_id);
                if (cur && eqState(cur, server)) continue;
                next.set(s.quiz_id, server);
                mutated = true;
            }
            return mutated ? next : prev;
        });
    }, [userId]);

    // ── hydrateReactions (chunked RPCs) ──
    const hydrateReactions = useCallback(async (quizIds: string[]) => {
        if (quizIds.length === 0) return;
        const newIds = quizIds.filter(
            (id) => !hydratedReactionsRef.current.has(id) && !globalInFlightReactions.has(id)
        );
        if (newIds.length === 0) return;

        if (isOffline()) return;

        // Chunk to avoid opening too many sockets on weak networks.
        for (let i = 0; i < newIds.length; i += REACTION_CHUNK_SIZE) {
            const chunk = newIds.slice(i, i + REACTION_CHUNK_SIZE);
            const results = await Promise.all(
                chunk.map(async (id) => {
                    if (globalInFlightReactions.has(id)) return null;
                    const p = (async () => {
                        try {
                            const { data, error } = await supabase.rpc("get_quiz_reactions", {
                                p_quiz_id: id,
                            });
                            if (error) { console.error("hydrateReactions:", error); return null; }
                            hydratedReactionsRef.current.add(id);
                            const row = Array.isArray(data) ? data[0] : data;
                            return { id, row };
                        } finally {
                            globalInFlightReactions.delete(id);
                        }
                    })();
                    globalInFlightReactions.set(id, p);
                    return p;
                })
            );

            if (!isMounted.current) return;

            setReactions((prev) => {
                let mutated = false;
                const next = new Map(prev);
                for (const r of results) {
                    if (!r || !r.row) continue;
                    const server = mapReactionsRow(r.row);
                    const cur = next.get(r.id);
                    // Preserve local myReaction if we have a non-null one (optimistic action).
                    const merged: QuizReactions = {
                        ...server,
                        myReaction: cur?.myReaction ?? server.myReaction,
                    };
                    if (cur && eqReactions(cur, merged)) continue;
                    next.set(r.id, merged);
                    mutated = true;
                }
                return mutated ? next : prev;
            });
        }
    }, []);

    // ── actions ──
    const reportStart = useCallback((quizId: string) => {
        setStats((prev) => {
            const cur = prev.get(quizId) ?? EMPTY_STATS;
            const next = new Map(prev);
            next.set(quizId, {
                ...cur,
                startCount: cur.startCount + 1,
                recentStarts24h: cur.recentStarts24h + 1,
            });
            return next;
        });
        void supabase.rpc("report_quiz_start", {
            p_quiz_id: quizId, p_session_id: sessionId,
        }).then(({ error }) => {
            if (error) console.error("report_quiz_start:", error);
        });
    }, []);

    const reportComplete = useCallback((quizId: string) => {
        const beforeStats = statsRef.current.get(quizId) ?? EMPTY_STATS;
        const beforeState = stateRef.current.get(quizId) ?? EMPTY_STATE;

        setStats((prev) => {
            const cur = prev.get(quizId) ?? EMPTY_STATS;
            const next = new Map(prev);
            next.set(quizId, { ...cur, completeCount: cur.completeCount + 1 });
            return next;
        });
        setUserState((prev) => {
            const cur = prev.get(quizId) ?? EMPTY_STATE;
            const next = new Map(prev);
            next.set(quizId, { ...cur, completedAt: new Date().toISOString() });
            return next;
        });

        void supabase.rpc("report_quiz_complete", { p_quiz_id: quizId }).then(({ error }) => {
            if (error) {
                console.error("report_quiz_complete:", error);
                writeStats(quizId, beforeStats);
                writeState(quizId, beforeState);
            }
        });
    }, [writeStats, writeState]);

    const rateQuiz = useCallback((quizId: string, rating: number) => {
        const clearing = rating === 0;
        const beforeState = stateRef.current.get(quizId) ?? EMPTY_STATE;
        const beforeStats = statsRef.current.get(quizId) ?? EMPTY_STATS;

        setUserState((prev) => {
            const cur = prev.get(quizId) ?? EMPTY_STATE;
            const next = new Map(prev);
            next.set(quizId, { ...cur, rating: clearing ? null : rating });
            return next;
        });

        void supabase.rpc("rate_quiz", {
            p_quiz_id: quizId, p_rating: clearing ? 0 : rating,
        }).then(({ data, error }) => {
            if (error) {
                console.error("rate_quiz:", error);
                writeState(quizId, beforeState);
                writeStats(quizId, beforeStats);
                return;
            }
            const row = Array.isArray(data) ? data[0] : data;
            if (row) {
                const cur = statsRef.current.get(quizId) ?? EMPTY_STATS;
                const server: QuizStats = {
                    ...cur,
                    ratingAvg: Number(row.rating_avg ?? 0),
                    ratingCount: Number(row.rating_count ?? 0),
                };
                writeStats(quizId, server);
            }
        });
    }, [writeStats, writeState]);

    const toggleBookmark = useCallback((quizId: string) => {
        const beforeState = stateRef.current.get(quizId) ?? EMPTY_STATE;
        const beforeStats = statsRef.current.get(quizId) ?? EMPTY_STATS;
        const wasBookmarked = beforeState.bookmarked;

        setUserState((prev) => {
            const cur = prev.get(quizId) ?? EMPTY_STATE;
            const next = new Map(prev);
            next.set(quizId, { ...cur, bookmarked: !cur.bookmarked });
            return next;
        });
        setStats((prev) => {
            const cur = prev.get(quizId) ?? EMPTY_STATS;
            const next = new Map(prev);
            next.set(quizId, {
                ...cur,
                bookmarkCount: Math.max(0, cur.bookmarkCount + (wasBookmarked ? -1 : 1)),
            });
            return next;
        });

        void supabase.rpc("toggle_quiz_bookmark", { p_quiz_id: quizId })
            .then(({ data, error }) => {
                if (error) {
                    console.error("toggle_bookmark:", error);
                    writeState(quizId, beforeState);
                    writeStats(quizId, beforeStats);
                    return;
                }
                const row = Array.isArray(data) ? data[0] : data;
                if (!row) {
                    writeState(quizId, beforeState);
                    writeStats(quizId, beforeStats);
                    return;
                }
                writeState(quizId, {
                    ...beforeState,
                    bookmarked: !!row.bookmarked,
                });
                writeStats(quizId, {
                    ...beforeStats,
                    bookmarkCount: Number(row.bookmark_count ?? 0),
                });
            });
    }, [writeState, writeStats]);

    const reportShare = useCallback((quizId: string) => {
        setStats((prev) => {
            const cur = prev.get(quizId) ?? EMPTY_STATS;
            const next = new Map(prev);
            next.set(quizId, { ...cur, shareCount: cur.shareCount + 1 });
            return next;
        });
        void supabase.rpc("report_quiz_share", { p_quiz_id: quizId })
            .then(({ error }) => { if (error) console.error("report_quiz_share:", error); });
    }, []);

    const voteDifficulty = useCallback((quizId: string, vote: "easy" | "ok" | "hard") => {
        const beforeState = stateRef.current.get(quizId) ?? EMPTY_STATE;

        setUserState((prev) => {
            const cur = prev.get(quizId) ?? EMPTY_STATE;
            const next = new Map(prev);
            next.set(quizId, { ...cur, difficultyVote: vote });
            return next;
        });
        void supabase.rpc("vote_quiz_difficulty", {
            p_quiz_id: quizId, p_vote: vote,
        }).then(({ error }) => {
            if (error) {
                console.error("vote_difficulty:", error);
                writeState(quizId, beforeState);
            }
        });
    }, [writeState]);

    const toggleReaction = useCallback(
        async (quizId: string, reaction: ReactionType): Promise<void> => {
            const prev = reactionsRef.current.get(quizId) ?? EMPTY_REACTIONS;
            const isSame = prev.myReaction === reaction;

            const optimistic: QuizReactions = {
                likeCount:
                    (prev.myReaction === "like" ? Math.max(0, prev.likeCount - 1) : prev.likeCount) +
                    (!isSame && reaction === "like" ? 1 : 0),
                fireCount:
                    (prev.myReaction === "fire" ? Math.max(0, prev.fireCount - 1) : prev.fireCount) +
                    (!isSame && reaction === "fire" ? 1 : 0),
                loveCount:
                    (prev.myReaction === "love" ? Math.max(0, prev.loveCount - 1) : prev.loveCount) +
                    (!isSame && reaction === "love" ? 1 : 0),
                myReaction: isSame ? null : reaction,
            };

            setReactions((m) => {
                const next = new Map(m);
                next.set(quizId, optimistic);
                return next;
            });

            const { data, error } = await supabase.rpc("toggle_quiz_reaction", {
                p_quiz_id: quizId, p_reaction: reaction,
            });

            if (error) {
                console.error("toggle_quiz_reaction:", error);
                setReactions((m) => {
                    const next = new Map(m);
                    next.set(quizId, prev);
                    return next;
                });
                return;
            }

            const row = Array.isArray(data) ? data[0] : data;
            if (row) writeReactions(quizId, mapReactionsRow(row));
        },
        [writeReactions]
    );

    // ── stable getters ──
    const getStats = useCallback(
        (quizId: string) => statsRef.current.get(quizId) ?? EMPTY_STATS, []
    );
    const getUserState = useCallback(
        (quizId: string) => stateRef.current.get(quizId) ?? EMPTY_STATE, []
    );
    const getReactions = useCallback(
        (quizId: string) => reactionsRef.current.get(quizId) ?? EMPTY_REACTIONS, []
    );

    return {
        hydrateStats, hydrateUserState, hydrateReactions,
        reportStart, reportComplete, rateQuiz, toggleBookmark, reportShare, voteDifficulty,
        toggleReaction,
        getStats, getUserState, getReactions,
    };
}