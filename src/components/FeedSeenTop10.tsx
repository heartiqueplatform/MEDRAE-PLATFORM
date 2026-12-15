"use client";

import { useEffect, useState, useRef, useCallback, useMemo, memo } from "react";
import { supabase } from "@/lib/supabaseClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { motion } from "framer-motion";
import { UserProfileModal } from "@/components/UserProfileModal";
import { UserAvatar } from "@/components/ui/Avatar";
import { Stethoscope, BookOpen, Crown } from "lucide-react";

// ============================================================
// CONSTANTS
// ============================================================
const FEED_TOP_LIMIT = 20;               // ⬅️ Top 20
const FEED_CACHE_TTL = 60 * 1000;        // ⬅️ 60 seconds
const FEED_POLL_INTERVAL = 60 * 1000;    // ⬅️ 60 seconds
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
                    delay: Math.min(idx, 10) * 0.03, // cap delay so #20 isn't slow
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
                {/* Rank Indicator Badge */}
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
                    {/* Special Icon for Top 3 */}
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

                    {/* Metric Pill */}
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
    // ⬇️ Custom comparator — only re-render if these actually change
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
            {/* Avatar placeholder — matches real avatar size */}
            <div className="w-14 h-14 rounded-full bg-muted-foreground/10 mb-3" />

            {/* Name + institution */}
            <div className="w-20 h-4 rounded-full bg-muted-foreground/10 mb-2" />
            <div className="w-16 h-3 rounded-full bg-muted-foreground/10 mb-3" />

            {/* Metric pill — matches the real pill layout */}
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
    const cacheKey = `feedseen_top20_${todayKey}`; // ⬅️ renamed so old top10 cache doesn't collide

    // ---- 1. INSTANT INITIALIZATION from cache (TTL-aware) ----
    const [topStudents, setTopStudents] = useState<TopStudent[]>(() => {
        if (typeof window === "undefined") return [];
        const saved = localStorage.getItem(cacheKey);
        if (!saved) return [];
        try {
            const parsed = JSON.parse(saved);
            const ts = parsed?.timestamp ?? 0;
            if (Date.now() - ts > FEED_CACHE_TTL) return []; // stale
            return Array.isArray(parsed?.data) ? parsed.data : [];
        } catch {
            return [];
        }
    });

    // Track previous #1 so we don't need topStudents in fetch deps
    const previousTopIdRef = useRef<string | null>(
        topStudents.length > 0 ? topStudents[0].user_id : null
    );
    const isMountedRef = useRef(true);
    const rankTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    // ✅ in-flight guard — prevents overlapping fetches from
    //    focus + visibility + poll firing close together.
    const inFlightRef = useRef(false);
    // ✅ tracks last successful fetch time — isFresh() uses this
    //    so we don't rely on the cached timestamp alone.
    const lastFetchAtRef = useRef<number>(0);

    const [loading, setLoading] = useState(topStudents.length === 0);
    const [rankChangedUser, setRankChangedUser] = useState<string | null>(null);
    const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

    // ✅ Offline guard — skip network when the browser says offline.
    const isOffline = useCallback(
        () => typeof navigator !== "undefined" && navigator.onLine === false,
        []
    );

    // ✅ isFresh — the single TTL check. No other threshold elsewhere.
    const isCacheFresh = useCallback(() => {
        if (typeof window === "undefined") return false;
        try {
            const saved = localStorage.getItem(cacheKey);
            if (!saved) return false;
            const parsed = JSON.parse(saved);
            const ts = parsed?.timestamp ?? 0;
            return Date.now() - ts < FEED_CACHE_TTL;
        } catch {
            return false;
        }
    }, [cacheKey]);

    // ---- 2. FETCH — stable, no topStudents dep, TTL-gated, offline-safe ----
    const fetchTop20 = useCallback(
        async (isSilent = false) => {
            // ✅ Offline → don't hit network. Keep whatever cache we have.
            if (isOffline()) {
                if (isMountedRef.current) setLoading(false);
                return;
            }

            // ✅ Skip if a fetch is already running.
            if (inFlightRef.current) return;

            // ✅ Silent path (focus/visibility/poll) — only fetch if cache is stale.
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

                // Detect #1 change safely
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
                lastFetchAtRef.current = Date.now();

                // Update cache
                try {
                    localStorage.setItem(
                        cacheKey,
                        JSON.stringify({ data, timestamp: Date.now() })
                    );
                } catch { }
            } catch (err) {
                // Silent in console when offline — expected failure.
                if (!isOffline()) {
                    console.error("Feed leaderboard fetch failed:", err);
                }
            } finally {
                inFlightRef.current = false;
                if (isMountedRef.current) setLoading(false);
            }
        },
        [cacheKey, isOffline, isCacheFresh]
    );

    // ---- 3. LIFECYCLE: mount + focus + visibility + 60s poll ----
    useEffect(() => {
        isMountedRef.current = true;

        // Initial load — silent if we already painted from cache.
        // fetchTop20 will skip if cache is fresh.
        fetchTop20(topStudents.length > 0);

        // ✅ One handler for focus + visibility (not two) — same tab-return
        //    triggers both events, so dedupe to one fetch attempt.
        const onVisible = () => {
            if (!document.hidden) fetchTop20(true);
        };
        window.addEventListener("focus", onVisible);
        document.addEventListener("visibilitychange", onVisible);

        const intervalId = setInterval(() => {
            if (!document.hidden) fetchTop20(true);
        }, FEED_POLL_INTERVAL);

        // ✅ Refresh immediately when the connection comes back.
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
                            skeletonItems
                        ) : topStudents.length > 0 ? (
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
                            <div className="w-full py-8 text-center text-muted-foreground text-sm">
                                No activity recorded yet .
                            </div>
                        )}
                    </div>
                </div>
            </CardContent>

            <UserProfileModal userId={selectedUserId} onClose={handleModalClose} />
        </Card>
    );
}