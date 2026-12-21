"use client";

import { useEffect, useState, useRef, useCallback, useMemo, memo } from "react";
import { supabase } from "@/lib/supabaseClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { motion } from "framer-motion";
import { UserProfileModal } from "@/components/UserProfileModal";
import { UserAvatar } from "@/components/ui/avatar";
import { Stethoscope, BookOpen, Crown } from "lucide-react";

// ============================================================
// CONSTANTS
// ============================================================
const FEED_TOP_LIMIT = 20;               // Top 20
const FEED_CACHE_TTL = 60 * 1000;        // fresh window for background refresh
const FEED_POLL_INTERVAL = 60 * 1000;    // poll interval
const FEED_SELECT_COLS =
    "user_id, username, name, avatar_url, institution, seen_count";

// ============================================================
// TYPES
// ============================================================
interface TopStudent {
    user_id: string;
    username: string | null;
    name: string | null;
    avatar_url: string | null;
    institution: string | null;
    seen_count: number;
}

type CacheEnvelope = {
    data: TopStudent[];
    timestamp: number;
};

// ============================================================
// CACHE HELPERS  (local-first: read regardless of age)
// ============================================================

/**
 * Read the cached leaderboard.
 * Returns the cached array + its age, or null if nothing usable is stored.
 * NOTE: we do NOT discard stale data. Stale data is still shown to the user;
 * it only tells us we should try a background refresh when online.
 */
function readCachedLeaderboard(cacheKey: string): CacheEnvelope | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(cacheKey);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as CacheEnvelope;
        if (!parsed || !Array.isArray(parsed.data)) return null;
        return {
            data: parsed.data,
            timestamp: Number(parsed.timestamp ?? 0),
        };
    } catch {
        return null;
    }
}

function writeCachedLeaderboard(cacheKey: string, data: TopStudent[]) {
    if (typeof window === "undefined") return;
    try {
        const envelope: CacheEnvelope = { data, timestamp: Date.now() };
        localStorage.setItem(cacheKey, JSON.stringify(envelope));
    } catch { /* quota */ }
}

// ============================================================
// TOP STUDENT CARD (memoized with custom comparator)
// ============================================================
const TopStudentCard = memo(
    ({
        student,
        idx,
        isRankChanged,
        onSelect,
    }: {
        student: TopStudent;
        idx: number;
        isRankChanged: boolean;
        onSelect: (userId: string) => void;
    }) => {
        return (
            <motion.div
                onClick={() => onSelect(student.user_id)}
                initial={{ opacity: 0, y: 15 }}
                animate={{
                    opacity: 1,
                    y: isRankChanged ? [0, -8, 0] : 0,
                    scale: isRankChanged ? [1, 1.05, 1] : 1,
                }}
                transition={{
                    delay: Math.min(idx, 10) * 0.03,
                    type: "spring",
                    stiffness: 200,
                    damping: 15,
                    duration: 0.2,
                }}
                whileHover={{ y: -5 }}
                whileTap={{ scale: 0.97 }}
                className={`relative flex-shrink-0 w-40 p-4 rounded-xl border-0 transition-all cursor-pointer group active:scale-98
                    ${idx === 0
                        ? "bg-gradient-to-b from-amber-50 to-white dark:from-amber-950/20 dark:to-card border-0 shadow-none"
                        : "bg-card border-0"}`}
                style={{ touchAction: "manipulation", willChange: "transform" }}
            >
                <div
                    className={`absolute -top-2 -right-2 w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold border-0 shadow-sm
                        ${idx === 0
                            ? "bg-amber-500 text-white border-0"
                            : idx === 1
                                ? "bg-slate-400 text-white border-0"
                                : idx === 2
                                    ? "bg-orange-500 text-white border-0"
                                    : "bg-muted text-muted-foreground border-0"}`}
                >
                    {idx + 1}
                </div>

                <div className="flex flex-col items-center">
                    <div className="h-6 mb-1">
                        {idx === 0 ? (
                            <Crown className="w-5 h-5 text-amber-500" />
                        ) : idx <= 2 ? (
                            <Stethoscope
                                className={`w-4 h-4 ${idx === 1 ? "text-slate-400" : "text-orange-400"}`}
                            />
                        ) : null}
                    </div>

                    <div className="relative mb-3">
                        <UserAvatar
                            src={student.avatar_url}
                            name={student.name || student.username || "Student"}
                            size="md"
                            className={`!w-14 !h-14 rounded-full object-cover transition-transform group-hover:scale-105
        ${idx === 0 ? "ring-2 ring-amber-400" : "ring-1 ring-border"}`}
                        />
                    </div>

                    <div className="text-center space-y-1 w-full mb-3">
                        <p className="font-bold text-sm text-foreground truncate px-1">
                            {student.name || student.username || "Student"}
                        </p>
                        <p className="text-[10px] font-medium text-muted-foreground truncate uppercase tracking-tighter opacity-80">
                            {student.institution || "Global Learner"}
                        </p>
                    </div>

                    <div
                        className={`w-full py-2 px-1 rounded-xl border-0 flex flex-col items-center gap-0.5
                            ${idx === 0
                                ? "bg-amber-100/50 dark:bg-amber-900/20 border-0"
                                : "bg-muted/50 border-transparent"}`}
                    >
                        <div className="flex items-center gap-1.5 font-bold text-xs text-primary">
                            <BookOpen className="w-3 h-3 flex-shrink-0" />
                            {student.seen_count ?? 0}
                        </div>
                        <span className="text-[9px] font-bold text-muted-foreground uppercase">
                            Questions
                        </span>
                    </div>
                </div>
            </motion.div>
        );
    },
    (prev, next) =>
        prev.student.user_id === next.student.user_id &&
        prev.student.seen_count === next.student.seen_count &&
        prev.student.name === next.student.name &&
        prev.student.username === next.student.username &&
        prev.student.avatar_url === next.student.avatar_url &&
        prev.student.institution === next.student.institution &&
        prev.idx === next.idx &&
        prev.isRankChanged === next.isRankChanged &&
        prev.onSelect === next.onSelect
);

TopStudentCard.displayName = "TopStudentCard";

// ============================================================
// SKELETON
// ============================================================
const SkeletonCard = () => (
    <div
        className="flex-shrink-0 w-40 p-4 rounded-xl border-0 bg-muted/30 shadow-none animate-pulse"
        aria-hidden="true"
    >
        <div className="flex flex-col items-center">
            <div className="w-14 h-14 rounded-full bg-muted-foreground/10 mb-3" />
            <div className="w-20 h-4 rounded-full bg-muted-foreground/10 mb-2" />
            <div className="w-16 h-3 rounded-full bg-muted-foreground/10 mb-3" />
            <div className="w-full py-2 px-1 rounded-xl bg-muted/50 flex flex-col items-center gap-1.5">
                <div className="w-10 h-3 rounded-full bg-muted-foreground/10" />
                <div className="w-14 h-2 rounded-full bg-muted-foreground/10" />
            </div>
        </div>
    </div>
);

// ============================================================
// MAIN COMPONENT
// ============================================================
export default function FeedSeenTop10() {
    const todayKey = new Date().toISOString().slice(0, 10);
    const cacheKey = `feedseen_top20_${todayKey}`;

    // ---- 1. LOCAL-FIRST INITIALIZATION ----
    // We always seed from cache, even if it is stale. Staleness only means
    // "we should try a silent background refresh when online" — it must NOT
    // hide the previously cached profiles.
    const initialCacheRef = useRef<CacheEnvelope | null>(
        readCachedLeaderboard(cacheKey)
    );
    const [topStudents, setTopStudents] = useState<TopStudent[]>(
        () => initialCacheRef.current?.data ?? []
    );
    // Was the seeded data already stale (or missing)?
    const [isStale, setIsStale] = useState<boolean>(() => {
        const c = initialCacheRef.current;
        if (!c) return true;
        return Date.now() - c.timestamp >= FEED_CACHE_TTL;
    });

    // ---- 2. REFS ----
    const previousTopIdRef = useRef<string | null>(
        initialCacheRef.current?.data?.[0]?.user_id ?? null
    );
    const isMountedRef = useRef(true);
    const rankTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const inFlightRef = useRef(false);

    const [loading, setLoading] = useState<boolean>(
        () => (initialCacheRef.current?.data?.length ?? 0) === 0
    );
    const [rankChangedUser, setRankChangedUser] = useState<string | null>(null);
    const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

    // ---- 3. HELPERS ----
    const isOffline = useCallback(
        () => typeof navigator !== "undefined" && navigator.onLine === false,
        []
    );

    /**
     * True when the cache exists AND is within the fresh window.
     * Used to decide whether a *silent* refresh should even bother.
     */
    const isCacheFresh = useCallback(() => {
        const c = readCachedLeaderboard(cacheKey);
        if (!c) return false;
        return Date.now() - c.timestamp < FEED_CACHE_TTL;
    }, [cacheKey]);

    // ---- 4. FETCH — cache-first, stale-while-revalidate, offline-safe ----
    const fetchTop20 = useCallback(
        async (isSilent = false) => {
            // Offline → keep whatever we already have. NEVER clear the list.
            if (isOffline()) {
                if (isMountedRef.current) setLoading(false);
                return;
            }

            // Deduplicate concurrent fetches.
            if (inFlightRef.current) return;

            // Silent path (focus / visibility / poll): only hit network
            // when the cache is actually stale or missing.
            if (isSilent && isCacheFresh()) return;

            inFlightRef.current = true;
            if (!isSilent) setLoading(true);

            try {
                const { data, error } = await supabase
                    .from("qfeed_seen_leaderboard")
                    .select(FEED_SELECT_COLS)
                    .order("seen_count", { ascending: false })
                    .limit(FEED_TOP_LIMIT);

                if (error) throw error;
                if (!isMountedRef.current) return;
                if (!data || data.length === 0) return;

                // Detect #1 change safely.
                const newTopId = data[0]?.user_id ?? null;
                const oldTopId = previousTopIdRef.current;

                if (oldTopId && newTopId && oldTopId !== newTopId) {
                    setRankChangedUser(newTopId);
                    if (rankTimeoutRef.current) clearTimeout(rankTimeoutRef.current);
                    rankTimeoutRef.current = setTimeout(() => {
                        if (isMountedRef.current) setRankChangedUser(null);
                    }, 3000);
                }
                previousTopIdRef.current = newTopId;

                setTopStudents(data);
                setIsStale(false);
                writeCachedLeaderboard(cacheKey, data);
            } catch (err) {
                if (!isOffline()) {
                    console.error("Feed leaderboard fetch failed:", err);
                }
                // On failure we keep the cached list visible. Nothing else to do.
            } finally {
                inFlightRef.current = false;
                if (isMountedRef.current) setLoading(false);
            }
        },
        [cacheKey, isOffline, isCacheFresh]
    );

    // ---- 5. LIFECYCLE: mount + focus/visibility + poll + online ----
    useEffect(() => {
        isMountedRef.current = true;

        // Initial load — silent if we already have something to show.
        // If cache is fresh, fetchTop20(true) will skip; if stale it refreshes.
        const hasCache = (initialCacheRef.current?.data?.length ?? 0) > 0;
        fetchTop20(hasCache);

        const onVisible = () => {
            if (!document.hidden) fetchTop20(true);
        };
        window.addEventListener("focus", onVisible);
        document.addEventListener("visibilitychange", onVisible);

        const intervalId = setInterval(() => {
            if (!document.hidden) fetchTop20(true);
        }, FEED_POLL_INTERVAL);

        const onOnline = () => {
            fetchTop20(true);
        };
        window.addEventListener("online", onOnline);

        return () => {
            isMountedRef.current = false;
            window.removeEventListener("focus", onVisible);
            document.removeEventListener("visibilitychange", onVisible);
            window.removeEventListener("online", onOnline);
            clearInterval(intervalId);
            if (rankTimeoutRef.current) clearTimeout(rankTimeoutRef.current);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fetchTop20]);

    // ---- Handlers ----
    const handleStudentSelect = useCallback(
        (userId: string) => setSelectedUserId(userId),
        []
    );
    const handleModalClose = useCallback(() => setSelectedUserId(null), []);

    // ---- Skeleton (memoized) ----
    const skeletonItems = useMemo(
        () => Array.from({ length: 6 }).map((_, idx) => <SkeletonCard key={idx} />),
        []
    );

    // ---- Render ----
    return (
        <Card className="rounded-xl border-0 bg-card shadow-sm w-full max-w-full overflow-hidden mt-1">
            <CardHeader className="pb-3 px-4 pt-5">
                <div className="flex items-center justify-between">
                    <div className="space-y-1">
                        <CardTitle className="flex items-center gap-2 text-xl font-bold">
                            Feed Mastery
                        </CardTitle>
                    </div>
                </div>
            </CardHeader>

            <CardContent className="px-4 pb-6">
                <div className="relative w-full">
                    <div
                        className="flex gap-3 overflow-x-auto pb-4 pt-2 hide-scrollbar"
                        style={{ WebkitOverflowScrolling: "touch" }}
                    >
                        {loading && topStudents.length === 0 ? (
                            // Only show skeleton when we have NOTHING to show
                            // (first-ever load with no cache).
                            skeletonItems
                        ) : topStudents.length > 0 ? (
                            // Cache-first: cached profiles stay visible even
                            // when offline or while a silent refresh is running.
                            topStudents.map((student, idx) => (
                                <TopStudentCard
                                    key={student.user_id}
                                    student={student}
                                    idx={idx}
                                    isRankChanged={rankChangedUser === student.user_id}
                                    onSelect={handleStudentSelect}
                                />
                            ))
                        ) : (
                            // Genuinely no data anywhere (no cache + offline or
                            // server returned empty).
                            <div className="w-full py-8 text-center text-muted-foreground text-sm">
                                {isOffline()
                                    ? "You're offline — no saved rankings yet."
                                    : "No activity recorded yet."}
                            </div>
                        )}
                    </div>
                </div>
            </CardContent>

            <UserProfileModal userId={selectedUserId} onClose={handleModalClose} />
        </Card>
    );
}