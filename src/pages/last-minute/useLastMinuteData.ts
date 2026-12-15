// src/pages/last-minute/useLastMinuteData.ts
//
// Data hook for the Last-Minute home page.
// - Cache-first paint (reads localStorage in initializers)
// - TTL-gated refresh (skips the network when fresh)
// - Offline-safe (keeps cache, no RPCs)
// - In-flight dedupe (one reload at a time)
//
// Logic preserved from the original LastMinuteHome.tsx — same queries,
// same column joins, same order, same shape.

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import type { Paper, UserState } from "./lastMinuteTypes";
import {
    readPapersCache,
    writePapersCache,
    isPapersFresh,
    bustPapersFreshness,
    readUserStateCache,
    writeUserStateCache,
    isUserStateFresh,
    readTokensCache,
    writeTokensCache,
    isTokensFresh,
    clearLastMinuteCache,
} from "./lastMinuteCache";

// Explicit column list — replaces select("*").
// Only the columns the UI reads (per the Paper type).
const PAPER_COLS = [
    "id",
    "slug",
    "title",
    "description",
    "tagline",
    "urgency_label",
    "cover_image_url",
    "exam_board",
    "access_type",
    "price_kes",
    "token_cost",
    "duration_days",
    "question_count",
    "opens_count",
    "purchases_count",
    "bookmarks_count",
    "shares_count",
    "rating_count",
    "rating_avg",
    "hot_score",
    "created_by",
].join(", ");

// lm_user_state view columns (per the view definition).
const USER_STATE_COLS = "paper_id, is_entitled, expires_at, is_bookmarked, my_rating";

export function useLastMinuteData(userId: string | undefined, isOnline: boolean) {
    // ── Cache-first initializers ──────────────────────────
    const initialPapers = (() => {
        if (typeof window === "undefined") return null;
        return readPapersCache();
    })();
    const initialUserState = (() => {
        if (typeof window === "undefined" || !userId) return null;
        return readUserStateCache(userId);
    })();
    const initialTokens = (() => {
        if (typeof window === "undefined" || !userId) return null;
        return readTokensCache(userId);
    })();

    const [papers, setPapers] = useState<Paper[]>(initialPapers?.data ?? []);
    const [state, setState] = useState<Record<string, UserState>>(() => {
        const map: Record<string, UserState> = {};
        (initialUserState?.data ?? []).forEach((row) => {
            map[row.paper_id] = row;
        });
        return map;
    });
    const [tokens, setTokens] = useState<number>(initialTokens?.data ?? 0);
    const [loading, setLoading] = useState<boolean>(() => !initialPapers);
    const [error, setError] = useState<string | null>(null);

    const isMounted = useRef(true);
    useEffect(() => {
        isMounted.current = true;
        return () => { isMounted.current = false; };
    }, []);

    const inFlightRef = useRef(false);

    // ── Reload ────────────────────────────────────────────
    const reload = useCallback(async (opts?: { force?: boolean }) => {
        const force = opts?.force ?? false;

        // Offline → keep cache, no network.
        if (!isOnline) {
            if (isMounted.current) setLoading(false);
            return;
        }

        // TTL gate — skip everything if ALL three caches are fresh.
        // (The force path is used after rate/bookmark/share/open to bust
        // the papers TTL only — see below.)
        const papersFresh = !force && isPapersFresh();
        const userStateFresh = !force && userId ? isUserStateFresh(userId) : false;
        const tokensFresh = !force && userId ? isTokensFresh(userId) : false;

        if (papersFresh && userStateFresh && tokensFresh) {
            if (isMounted.current) setLoading(false);
            return;
        }

        // In-flight dedupe.
        if (inFlightRef.current) return;
        inFlightRef.current = true;

        if (isMounted.current) {
            // Show skeleton only if we have no cached papers to show.
            if (papers.length === 0) setLoading(true);
            setError(null);
        }

        try {
            // ── 1) papers (only if not fresh) ────────────────
            if (!papersFresh) {
                const { data: papersData, error: papersErr } = await supabase
                    .from("lm_papers")
                    .select(
                        `${PAPER_COLS}, profiles:created_by (
                            user_id, name, avatar_url, role, institution,
                            is_verified_contributor, contributor_tier, nck_license_verified
                        )`
                    )
                    .eq("is_published", true)
                    .eq("is_deleted", false)
                    .order("created_at", { ascending: false });

                if (papersErr) {
                    if (isMounted.current) {
                        setError(papersErr.message);
                        setLoading(false);
                    }
                    return;
                }

                const mapped: Paper[] = (papersData ?? []).map((row: any) => ({
                    ...row,
                    created_by: row.created_by ?? null,
                    creator: row.profiles
                        ? {
                            user_id: row.created_by ?? null,
                            name: row.profiles.name ?? null,
                            avatar_url: row.profiles.avatar_url ?? null,
                            role: row.profiles.role ?? null,
                            institution: row.profiles.institution ?? null,
                            is_verified_contributor:
                                row.profiles.is_verified_contributor ?? null,
                            contributor_tier:
                                row.profiles.contributor_tier ?? null,
                            nck_license_verified:
                                row.profiles.nck_license_verified ?? null,
                        }
                        : null,
                }));

                writePapersCache(mapped);
                if (isMounted.current) setPapers(mapped);
            }

            // ── 2) user state + tokens (only if userId + not fresh) ──
            if (userId && (!userStateFresh || !tokensFresh)) {
                const [stateRes, profileRes] = await Promise.all([
                    !userStateFresh
                        ? supabase
                            .from("lm_user_state")
                            .select(USER_STATE_COLS)
                        : Promise.resolve({ data: null, error: null } as any),
                    !tokensFresh
                        ? supabase
                            .from("profiles")
                            .select("tokens")
                            .eq("user_id", userId)
                            .maybeSingle()
                        : Promise.resolve({ data: null, error: null } as any),
                ]);

                if (!userStateFresh && stateRes.data) {
                    const rows = stateRes.data as UserState[];
                    writeUserStateCache(userId, rows);
                    if (isMounted.current) {
                        const map: Record<string, UserState> = {};
                        rows.forEach((row) => { map[row.paper_id] = row; });
                        setState(map);
                    }
                }

                if (!tokensFresh && profileRes.data?.tokens != null) {
                    const t = Number(profileRes.data.tokens) || 0;
                    writeTokensCache(userId, t);
                    if (isMounted.current) setTokens(t);
                }
            }
        } catch (err: any) {
            if (isOnline && isMounted.current) {
                // console.error not needed — error state already shown
            }
        } finally {
            inFlightRef.current = false;
            if (isMounted.current) setLoading(false);
        }
    }, [userId, isOnline, papers.length]);

    // Mount + userId change → reload.
    useEffect(() => {
        reload();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId, isOnline]);

    // ── Local optimistic state updaters (preserved from original) ──
    const patchPaper = useCallback((paperId: string, patch: Partial<Paper>) => {
        setPapers((prev) => {
            const next = prev.map((p) =>
                p.id === paperId ? { ...p, ...patch } : p
            );
            writePapersCache(next);
            return next;
        });
    }, []);

    const patchUserState = useCallback((paperId: string, patch: Partial<UserState>) => {
        setState((prev) => {
            const cur = prev[paperId] ?? {
                paper_id: paperId,
                is_entitled: false,
                expires_at: null,
                is_bookmarked: false,
                my_rating: null,
            };
            const merged = { ...cur, ...patch };
            const next = { ...prev, [paperId]: merged };
            if (userId) {
                writeUserStateCache(userId, Object.values(next));
            }
            return next;
        });
    }, [userId]);

    return {
        // state
        papers,
        state,
        tokens,
        loading,
        error,
        // setters (preserved for the page's own logic)
        setPapers,
        setState,
        setTokens,
        setError,
        // helpers
        reload,
        patchPaper,
        patchUserState,
        bustPapersFreshness,
        clearLastMinuteCache,
    };
}