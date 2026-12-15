// src/pages/last-minute/LastMinuteHome.tsx
//
// The page — orchestration only. All fetching is in useLastMinuteData,
// all cards in LastMinuteCards, filters in LastMinuteFilters, header in
// LastMinuteHeader, skeletons + empty states in LastMinuteSkeleton.

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { PlusCircle, Sparkles } from "lucide-react";
import { useUser } from "@supabase/auth-helpers-react";
import { useHomeRoute } from "@/hooks/useHomeRoute";
import { useUserRole } from "@/context/UserRoleContext";
import { useConnectivity } from "@/context/ConnectivityContext";
import { playSound } from "@/lib/soundManager";
import { UserProfileModal } from "@/components/UserProfileModal";
import { getLastMinuteCopy, type LastMinuteMode } from "@/lib/lastMinute/lastMinuteCopy";
import { getCachedPremium, resolveSubscription } from "@/lib/subscription";
import { supabase } from "@/lib/supabaseClient";
import {
    BOARDS, type BoardFilter, type Paper, type UserState,
} from "./lastMinuteTypes";
import { useLastMinuteData } from "./useLastMinuteData";
import { LastMinuteHeader } from "./LastMinuteHeader";
import { LastMinuteHero } from "./LastMinuteHero";
import { LastMinuteFilters } from "./LastMinuteFilters";
import { LastMinuteCards } from "./LastMinuteCards";
import {
    LastMinuteSkeleton,
    LastMinuteOffline,
    LastMinuteError,
    LastMinuteEmpty,
} from "./LastMinuteSkeleton";

export default function LastMinuteHome() {
    const navigate = useNavigate();
    const home = useHomeRoute();
    const user = useUser();
    const { isOnline } = useConnectivity();
    const { role } = useUserRole();
    const mode: LastMinuteMode = role === "tutor" ? "tutor" : "student";
    const copy = useMemo(() => getLastMinuteCopy(mode), [mode]);

    // Data layer — cache-first, TTL gate, offline, inFlightRef
    const {
        papers,
        state,
        tokens,
        loading,
        error,
        reload,
        patchPaper,
        patchUserState,
        bustPapersFreshness,
    } = useLastMinuteData(user?.id, isOnline);

    const [board, setBoard] = useState<BoardFilter>("All");
    const [query, setQuery] = useState("");
    const [bubbleKey, setBubbleKey] = useState<string | null>(null);
    const [selectedCreatorId, setSelectedCreatorId] = useState<string | null>(null);
    const [isPremium, setIsPremium] = useState<boolean>(
        () => getCachedPremium(user?.id) ?? false
    );
    const contentRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!bubbleKey) return;
        const t = setTimeout(() => setBubbleKey(null), 600);
        return () => clearTimeout(t);
    }, [bubbleKey]);

    // Premium status — seed from cache, refresh in background
    useEffect(() => {
        if (!user?.id) return;
        let cancelled = false;
        const cached = getCachedPremium(user.id);
        if (cached !== null && !cancelled) setIsPremium(cached);

        resolveSubscription(user.id)
            .then((snap) => { if (!cancelled) setIsPremium(snap.isPremium); })
            .catch(() => { /* ignore */ });

        const onOnline = () => {
            resolveSubscription(user.id, { force: true })
                .then((snap) => { if (!cancelled) setIsPremium(snap.isPremium); })
                .catch(() => { /* ignore */ });
        };
        window.addEventListener("online", onOnline);
        return () => {
            cancelled = true;
            window.removeEventListener("online", onOnline);
        };
    }, [user?.id]);

    const filtered = useMemo(() => {
        const needle = query.trim().toLowerCase();
        return papers.filter((p) => {
            const boardOk = board === "All" || (p.exam_board || "").toUpperCase() === board;
            const qOk =
                !needle ||
                p.title.toLowerCase().includes(needle) ||
                (p.description ?? "").toLowerCase().includes(needle) ||
                (p.tagline ?? "").toLowerCase().includes(needle);
            return boardOk && qOk;
        });
    }, [papers, board, query]);

    const searchOrFilterActive = !!query || board !== "All";

    const handleBack = () => {
        playSound("tap");
        if (navigator.vibrate) navigator.vibrate(20);
        if (searchOrFilterActive) {
            setQuery("");
            setBoard("All");
            contentRef.current?.scrollTo({ top: 0, behavior: "smooth" });
            return;
        }
        navigate(home, { replace: true });
    };

    const toggleBookmark = useCallback(async (paper: Paper) => {
        const cur = state[paper.id]?.is_bookmarked ?? false;
        // Optimistic — update user state + paper count
        patchUserState(paper.id, { is_bookmarked: !cur });
        patchPaper(paper.id, { bookmarks_count: Math.max(0, paper.bookmarks_count + (cur ? -1 : 1)) });
        setBubbleKey(`bm:${paper.id}`);
        if (navigator.vibrate) navigator.vibrate(30);

        if (!isOnline) return; // offline → optimistic only
        await supabase.rpc("lm_toggle_bookmark", { p_paper_id: paper.id });
        bustPapersFreshness();
    }, [state, isOnline, patchPaper, patchUserState]);

    const rate = useCallback(async (paper: Paper, n: number) => {
        const cur = state[paper.id]?.my_rating ?? 0;
        if (n !== 0 && cur === n) return;
        patchUserState(paper.id, { my_rating: n === 0 ? null : n });
        setBubbleKey(`rt:${paper.id}:${n}`);
        if (navigator.vibrate) navigator.vibrate(20);

        if (!isOnline) return; // offline → optimistic only
        await supabase.rpc("lm_rate_paper", { p_paper_id: paper.id, p_rating: n });
        bustPapersFreshness();
        await reload({ force: true });
    }, [state, isOnline, patchUserState, bustPapersFreshness, reload]);

    const share = useCallback(async (paper: Paper) => {
        const url = `${window.location.origin}/last-minute/${paper.slug}`;
        try {
            if (navigator.share) await navigator.share({ title: paper.title, url });
            else await navigator.clipboard.writeText(url);
            if (!isOnline) return;
            await supabase.rpc("lm_record_share", { p_paper_id: paper.id });
            patchPaper(paper.id, { shares_count: paper.shares_count + 1 });
            bustPapersFreshness();
        } catch { /* cancelled */ }
    }, [isOnline, patchPaper, bustPapersFreshness]);

    const openPaper = useCallback((paper: Paper) => {
        playSound("tap");
        if (navigator.vibrate) navigator.vibrate(20);
        if (isOnline) {
            supabase.rpc("lm_record_open", { p_paper_id: paper.id }).then(() => { });
        }
        navigate(`/last-minute/${paper.slug}`);
    }, [isOnline, navigate]);

    const entitledCount = Object.values(state).filter((s) => s.is_entitled).length;
    const cheapest = papers.reduce<number | null>(
        (acc, p) =>
            p.access_type === "paid" && p.price_kes > 0 && (acc === null || p.price_kes < acc)
                ? p.price_kes
                : acc,
        null
    );

    return (
        <div className="h-[100dvh] w-full flex flex-col bg-background overflow-hidden">
            <LastMinuteHeader
                title={copy.headerTitle}
                tokens={tokens}
                onBack={handleBack}
            />

            <div
                ref={contentRef}
                className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden no-scrollbar
                    px-0 sm:px-6 md:px-4 lg:px-6"
            >
                <div className="w-full max-w-full space-y-2 pb-24 safe-bottom">
                    {mode === "tutor" && copy.tutorBanner && (
                        <div className="mx-4 sm:mx-0 mt-3 rounded-2xl bg-indigo-50 dark:bg-indigo-400/10 p-3 flex items-start gap-2">
                            <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                            <p className="text-[11px] leading-snug text-indigo-700 dark:text-indigo-300">
                                {copy.tutorBanner}
                            </p>
                        </div>
                    )}

                    <LastMinuteHero
                        heading={copy.heroHeading}
                        subheading={
                            cheapest !== null ? copy.heroSubheading(cheapest) : null
                        }
                        body={copy.heroBody}
                        papersCount={papers.length}
                        entitledCount={entitledCount}
                        papersCountLabel={copy.papersCountLabel}
                        unlockedLabel={copy.unlockedLabel}
                        visible={!loading}
                    />

                    <LastMinuteFilters
                        board={board}
                        onBoardChange={setBoard}
                        query={query}
                        onQueryChange={setQuery}
                        searchPlaceholder={copy.searchPlaceholder}
                    />

                    <section className="mt-3 px-2 sm:px-0">
                        {loading ? (
                            <LastMinuteSkeleton />
                        ) : !isOnline ? (
                            <LastMinuteOffline />
                        ) : error ? (
                            <LastMinuteError message={error} />
                        ) : filtered.length === 0 ? (
                            <LastMinuteEmpty
                                noPapersCopy={copy.emptyNoPapers}
                                noMatchesCopy={copy.emptyNoMatches}
                                hasPapers={papers.length > 0}
                                showClear={board !== "All" || !!query}
                                onClear={() => { setBoard("All"); setQuery(""); }}
                                clearCopy={copy.clearFilters}
                            />
                        ) : (
                            <LastMinuteCards
                                filtered={filtered}
                                state={state}
                                mode={mode}
                                isPremium={isPremium}
                                bubbleKey={bubbleKey}
                                copy={copy}
                                onSelectCreator={(id) => setSelectedCreatorId(id)}
                                onOpenPaper={openPaper}
                                onToggleBookmark={toggleBookmark}
                                onRate={rate}
                                onShare={share}
                                onSubscribeClick={() => navigate("/subscription")}
                            />
                        )}
                    </section>

                    {!loading && papers.length > 0 && (
                        <p className="mt-6 px-4 sm:px-0 text-[11px] text-muted-foreground text-center leading-relaxed">
                            {copy.footerDisclaimer}
                        </p>
                    )}
                </div>
            </div>

            {mode === "tutor" && copy.createCta && (
                <button
                    onClick={() => {
                        if (navigator.vibrate) navigator.vibrate(20);
                        navigate("/last-minute/create");
                    }}
                    className="fixed bottom-24 right-4 z-40 h-14 px-4 rounded-full bg-indigo-600 text-white
                        flex items-center gap-2 shadow-lg shadow-indigo-600/30 active:scale-95 transition-transform"
                    style={{ touchAction: "manipulation", marginBottom: "env(safe-area-inset-bottom, 0px)" }}
                >
                    <PlusCircle className="h-5 w-5" strokeWidth={2.5} />
                    <span className="text-[13px] font-bold">{copy.createCta}</span>
                </button>
            )}

            <UserProfileModal
                userId={selectedCreatorId}
                onClose={() => setSelectedCreatorId(null)}
            />
        </div>
    );
}