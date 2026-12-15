// src/pages/last-minute/gate/useGateData.ts
//
// Data hook for the Last-Minute gate page.
// - Cache-first paint (paper + access + userstate + profile)
// - TTL-gated refresh (skip network when fresh)
// - Offline-safe (keeps cache, no RPCs)
// - In-flight dedupe (one loadAll at a time)
// - Batched access check (RPC + view in parallel)
// - Removes the wasted `checkAccess(user.id, "")` call from the original.

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import type { Paper, Access, Creator } from "./gateTypes";
import { PAPER_COLS } from "./gateTypes";
import {
    readPaperCache, writePaperCache, isPaperFresh,
    readAccessCache, writeAccessCache, isAccessFresh,
    readUserStateCache, writeUserStateCache, isUserStateFresh,
    readProfileCache, writeProfileCache, isProfileFresh,
} from "./gateCache";

async function checkAccess(userId: string | undefined, paperId: string): Promise<Access> {
    if (!userId || !paperId) return null;
    const [rpc, stateRow] = await Promise.all([
        supabase.rpc("lm_has_access", { p_user_id: userId, p_paper_id: paperId }),
        supabase
            .from("lm_user_state")
            .select("is_entitled,expires_at,has_subscription")
            .eq("paper_id", paperId)
            .maybeSingle(),
    ]);
    if (rpc.error) return null;
    const isEntitled = !!rpc.data;
    if (!isEntitled) return null;
    const row: any = stateRow.data;
    return {
        is_entitled: true,
        expires_at: row?.expires_at ?? null,
        has_subscription: !!row?.has_subscription,
    };
}

export function useGateData(slug: string | undefined, userId: string | undefined, isOnline: boolean) {
    // Cache-first initializers
    const initialPaper = slug ? readPaperCache(slug) : null;
    const initialAccess = userId && initialPaper
        ? (readAccessCache(userId, initialPaper.id) ?? null)
        : null;
    const initialUserState = userId && initialPaper
        ? readUserStateCache(userId, initialPaper.id)
        : null;
    const initialProfile = userId ? readProfileCache(userId) : null;

    const [paper, setPaper] = useState<Paper | null>(initialPaper);
    const [creator, setCreator] = useState<Creator>({ name: null, avatar: null, role: null });
    const [access, setAccess] = useState<Access>(initialAccess);
    const [bookmarked, setBookmarked] = useState<boolean>(initialUserState?.bookmarked ?? false);
    const [myRating, setMyRating] = useState<number>(initialUserState?.rating ?? 0);
    const [tokens, setTokens] = useState<number>(initialProfile?.tokens ?? 0);
    const [phone, setPhone] = useState<string>(initialProfile?.phone ?? "");
    const [loading, setLoading] = useState<boolean>(() => {
        if (typeof window === "undefined") return true;
        if (!initialPaper) return true;
        // Paper cached → not loading
        return false;
    });

    const isMounted = useRef(true);
    useEffect(() => {
        isMounted.current = true;
        return () => { isMounted.current = false; };
    }, []);

    const inFlightRef = useRef(false);

    const loadAll = useCallback(async () => {
        if (!slug) return;

        // Offline → keep cache, no network
        if (!isOnline) {
            if (isMounted.current) setLoading(false);
            return;
        }

        // In-flight dedupe
        if (inFlightRef.current) return;
        inFlightRef.current = true;

        if (isMounted.current) {
            // Only show loading skeleton if we have no cached paper
            if (!paper) setLoading(true);
        }

        try {
            // ── 1) paper (cache-first) ─────────────────────
            let paperRow: Paper | null = null;
            if (isPaperFresh(slug)) {
                paperRow = readPaperCache(slug);
            } else {
                const { data: p } = await supabase
                    .from("lm_papers")
                    .select(PAPER_COLS)
                    .eq("slug", slug)
                    .eq("is_published", true)
                    .eq("is_deleted", false)
                    .maybeSingle();
                paperRow = (p ?? null) as Paper | null;
                if (paperRow) writePaperCache(slug, paperRow);
            }

            if (!isMounted.current) return;
            setPaper(paperRow);

            // ── 2) creator profile (no dedicated cache — piggybacks) ──
            if (paperRow?.created_by) {
                const { data: cp } = await supabase
                    .from("profiles")
                    .select("name, avatar_url, role")
                    .eq("user_id", paperRow.created_by)
                    .maybeSingle();
                if (cp && isMounted.current) {
                    setCreator({
                        name: cp.name ?? null,
                        avatar: cp.avatar_url ?? null,
                        role: cp.role ?? null,
                    });
                }
            }

            // ── 3) user-specific data (access + bookmark + rating + profile) ──
            if (paperRow && userId) {
                const needAccess = !isAccessFresh(userId, paperRow.id);
                const needUserState = !isUserStateFresh(userId, paperRow.id);
                const needProfile = !isProfileFresh(userId);

                // Access — cache-first
                if (needAccess) {
                    const a = await checkAccess(userId, paperRow.id);
                    writeAccessCache(userId, paperRow.id, a);
                    if (isMounted.current) setAccess(a);
                } else {
                    if (isMounted.current) setAccess(readAccessCache(userId, paperRow.id) ?? null);
                }

                // Bookmark + rating — cache-first (parallel queries)
                if (needUserState) {
                    const [bookmarkRes, ratingRes] = await Promise.all([
                        supabase.from("lm_paper_bookmarks").select("paper_id")
                            .eq("user_id", userId).eq("paper_id", paperRow.id).maybeSingle(),
                        supabase.from("lm_paper_ratings").select("rating")
                            .eq("user_id", userId).eq("paper_id", paperRow.id).maybeSingle(),
                    ]);
                    const bm = !!bookmarkRes.data;
                    const rt = ratingRes.data?.rating ?? 0;
                    writeUserStateCache(userId, paperRow.id, { bookmarked: bm, rating: rt });
                    if (isMounted.current) {
                        setBookmarked(bm);
                        setMyRating(rt);
                    }
                } else {
                    const cached = readUserStateCache(userId, paperRow.id);
                    if (cached && isMounted.current) {
                        setBookmarked(cached.bookmarked);
                        setMyRating(cached.rating);
                    }
                }

                // Profile (tokens + phone) — cache-first
                if (needProfile) {
                    const { data: prof } = await supabase
                        .from("profiles")
                        .select("tokens, phone")
                        .eq("user_id", userId)
                        .maybeSingle();
                    const next = {
                        tokens: prof?.tokens ?? 0,
                        phone: prof?.phone ?? "",
                    };
                    writeProfileCache(userId, next);
                    if (isMounted.current) {
                        setTokens(next.tokens);
                        if (next.phone && !phone) setPhone(next.phone);
                    }
                } else {
                    const cached = readProfileCache(userId);
                    if (cached && isMounted.current) {
                        setTokens(cached.tokens);
                        if (cached.phone && !phone) setPhone(cached.phone);
                    }
                }
            }
        } catch {
            /* keep cache — error is surfaced via the UI if truly no paper */
        } finally {
            inFlightRef.current = false;
            if (isMounted.current) setLoading(false);
        }
    }, [slug, userId, isOnline, paper, phone]);

    useEffect(() => {
        loadAll();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [slug, userId, isOnline]);

    // Local setters for optimistic updates
    const updatePaper = useCallback((patch: Partial<Paper>) => {
        setPaper((prev) => {
            if (!prev) return prev;
            const next = { ...prev, ...patch };
            if (slug) writePaperCache(slug, next);
            return next;
        });
    }, [slug]);

    const updateUserState = useCallback((patch: Partial<{ bookmarked: boolean; rating: number }>) => {
        if (!userId || !paper) return;
        const cur = readUserStateCache(userId, paper.id) ?? {
            bookmarked: bookmarked,
            rating: myRating,
        };
        const next = { ...cur, ...patch };
        writeUserStateCache(userId, paper.id, next);
        if (patch.bookmarked !== undefined) setBookmarked(patch.bookmarked);
        if (patch.rating !== undefined) setMyRating(patch.rating);
    }, [userId, paper, bookmarked, myRating]);

    return {
        // state
        paper,
        creator,
        access,
        bookmarked,
        myRating,
        tokens,
        phone,
        loading,
        // setters
        setPaper,
        setAccess,
        setBookmarked,
        setMyRating,
        setTokens,
        setPhone,
        // helpers
        loadAll,
        updatePaper,
        updateUserState,
        checkAccess,
    };
}