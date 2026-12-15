// src/components/progress/StudyProgress.tsx

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useNavigate } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import { AnimatePresence } from "framer-motion";
import { playSound } from "@/lib/soundManager";
import { useAuth } from "@/context/AuthProvider";
import { TriagePopup } from "@/components/progress/TriagePopup";
import { TRIAGE_LEVELS, getTriageCode } from "@/components/progress/triageConfig";
import { TermsButton } from "@/components/ui/TermsButton";

import {
    CACHE_DURATION,
    MINUTES_PER_QUESTION,
    loadFromLocalStorage,
    saveToLocalStorage,
    markTriagePopupShown,
} from "./cache";
import type { OverallStats, UnitSubject } from "./types";
import { UnitRow } from "./UnitRow";
import { TriageBanner } from "./TriageBanner";
import { StatsGrid } from "./StatsGrid";
import { MetricGuide } from "./MetricGuide";
import { SimulationAndTriviaSummary } from "./SimulationAndTriviaSummary";
import { UnitListSkeleton, EmptyUnits } from "./UnitListStates";

const vibrate = (p: number | number[] = 15) => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator)
        navigator.vibrate(p);
};
const tap = () => {
    playSound("ui-tap");
    vibrate(12);
};

const progressCache = new Map<string, any>();

export function StudyProgress() {
    const { user } = useAuth();
    const navigate = useNavigate();

    const [subjects, setSubjects] = useState<UnitSubject[]>([]);
    const [loading, setLoading] = useState(true);
    const [unitsWithStats, setUnitsWithStats] = useState<UnitSubject[]>([]);
    const [totalTopicsInApp, setTotalTopicsInApp] = useState(0);
    const [totalStarsEarned, setTotalStarsEarned] = useState(0);
    const [showProgressDescription, setShowProgressDescription] = useState(false);
    const [hasAnyData, setHasAnyData] = useState(false);
    const [showTriagePopup, setShowTriagePopup] = useState(false);

    const isMounted = useRef(true);
    const isFetchingProgress = useRef(false);
    const popupTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Always schedule the popup on load — same behavior as the original.
    const scheduleTriagePopup = useCallback(() => {
        if (popupTimer.current) clearTimeout(popupTimer.current);
        popupTimer.current = setTimeout(() => {
            popupTimer.current = null;
            if (isMounted.current) setShowTriagePopup(true);
        }, 500);
    }, []);

    useEffect(() => {
        isMounted.current = true;
        return () => {
            isMounted.current = false;
            if (popupTimer.current) {
                clearTimeout(popupTimer.current);
                popupTimer.current = null;
            }
        };
    }, []);

    const handleBack = useCallback(() => {
        tap();
        navigate("/dashboard/student", { replace: true });
    }, [navigate]);

    const fetchProgress = useCallback(
        async (showLoader = true) => {
            if (!user || isFetchingProgress.current) return;

            const now = Date.now();
            const cacheKey = `progress_v3_${user.id}`;

            const memCached = progressCache.get(cacheKey);
            if (
                memCached &&
                now - memCached.timestamp < CACHE_DURATION &&
                isMounted.current
            ) {
                setSubjects(memCached.subjects || []);
                setTotalStarsEarned(memCached.totalStarsEarned || 0);
                setUnitsWithStats(memCached.subjects || []);
                setTotalTopicsInApp(memCached.totalTopicsInApp || 0);
                setHasAnyData(memCached.hasAnyData || false);
                if (showLoader) setLoading(false);
                scheduleTriagePopup();
                return;
            }

            const lsCached = loadFromLocalStorage(user.id);
            if (lsCached && isMounted.current) {
                setSubjects(lsCached.subjects || []);
                setTotalStarsEarned(lsCached.totalStarsEarned || 0);
                setUnitsWithStats(lsCached.subjects || []);
                setTotalTopicsInApp(lsCached.totalTopicsInApp || 0);
                setHasAnyData(lsCached.hasAnyData || false);
                progressCache.set(cacheKey, {
                    subjects: lsCached.subjects,
                    totalStarsEarned: lsCached.totalStarsEarned,
                    totalTopicsInApp: lsCached.totalTopicsInApp,
                    hasAnyData: lsCached.hasAnyData || false,
                    timestamp: lsCached.timestamp,
                });
                if (showLoader) setLoading(false);
                scheduleTriagePopup();
            }

            if (showLoader && isMounted.current) setLoading(true);
            isFetchingProgress.current = true;

            try {
                const { data, error } = await supabase
                    .from("quiz_results")
                    .select("unit, score, total_questions, created_at")
                    .eq("user_id", user.id)
                    .order("created_at", { ascending: false });

                if (error) throw error;

                const { data: allQuizzes, error: quizError } = await supabase
                    .from("quizzes")
                    .select("unit, id, image_url");

                if (quizError) throw quizError;

                const unitImageMap = new Map<string, string>();
                (allQuizzes || []).forEach((q: any) => {
                    const key = q.unit || "Unknown";
                    if (q.image_url && !unitImageMap.has(key)) {
                        unitImageMap.set(key, q.image_url);
                    }
                });

                const totalTopicsInAppCount = allQuizzes?.length || 0;
                const hasData = data && data.length > 0;

                const grouped: Record<
                    string,
                    { highestProgress: number; attempts: number; totalQuestions: number }
                > = {};

                data?.forEach((res: any) => {
                    const key = res.unit || "Unknown";
                    const percent =
                        res.total_questions > 0
                            ? (res.score / res.total_questions) * 100
                            : 0;
                    const qCount = res.total_questions || 0;

                    if (!grouped[key]) {
                        grouped[key] = {
                            highestProgress: percent,
                            attempts: 1,
                            totalQuestions: qCount,
                        };
                    } else {
                        grouped[key].highestProgress = Math.max(
                            grouped[key].highestProgress,
                            percent
                        );
                        grouped[key].attempts += 1;
                        grouped[key].totalQuestions += qCount;
                    }
                });

                const computedUnits: UnitSubject[] = Object.keys(grouped).map(
                    (unitName) => {
                        const stats = grouped[unitName];
                        const bestPercent = stats.highestProgress;

                        let rating = 0;
                        if (bestPercent >= 90) rating = 5;
                        else if (bestPercent >= 75) rating = 4;
                        else if (bestPercent >= 60) rating = 3;
                        else if (bestPercent >= 45) rating = 2;
                        else if (bestPercent >= 30) rating = 1;

                        return {
                            id: unitName,
                            name: unitName,
                            imageUrl: unitImageMap.get(unitName) || null,
                            progress: Math.round(stats.highestProgress),
                            hoursStudied: +(
                                (stats.totalQuestions * MINUTES_PER_QUESTION) /
                                60
                            ).toFixed(1),
                            topicsCompleted: stats.attempts,
                            totalTopics:
                                allQuizzes?.filter((q: any) => q.unit === unitName)
                                    .length || stats.attempts,
                            rating,
                        };
                    }
                );

                computedUnits.sort((a, b) => b.progress - a.progress);

                const totalStars = computedUnits.reduce(
                    (acc, s) => acc + s.rating,
                    0
                );

                if (isMounted.current) {
                    setUnitsWithStats(computedUnits);
                    setSubjects(computedUnits);
                    setTotalStarsEarned(totalStars);
                    setTotalTopicsInApp(totalTopicsInAppCount);
                    setHasAnyData(hasData);

                    const newState = {
                        subjects: computedUnits,
                        totalStarsEarned: totalStars,
                        totalTopicsInApp: totalTopicsInAppCount,
                        hasAnyData: hasData,
                    };

                    saveToLocalStorage(user.id, newState);
                    progressCache.set(cacheKey, { ...newState, timestamp: now });

                    scheduleTriagePopup();
                }
            } catch (err) {
                console.error("Error fetching progress:", err);
            } finally {
                if (isMounted.current) {
                    if (showLoader) setLoading(false);
                }
                isFetchingProgress.current = false;
            }
        },
        [user, scheduleTriagePopup]
    );

    useEffect(() => {
        fetchProgress(true);
    }, [fetchProgress]);

    useEffect(() => {
        let focusTimer: ReturnType<typeof setTimeout> | undefined;
        let lastFocusRefresh = 0;

        const handleFocus = () => {
            if (focusTimer) clearTimeout(focusTimer);
            focusTimer = setTimeout(() => {
                const now = Date.now();
                if (now - lastFocusRefresh < 30000) return;
                lastFocusRefresh = now;
                if (user && isMounted.current) fetchProgress(false);
            }, 500);
        };

        window.addEventListener("focus", handleFocus);
        return () => {
            window.removeEventListener("focus", handleFocus);
            if (focusTimer) clearTimeout(focusTimer);
        };
    }, [user, fetchProgress]);

    const overallStats: OverallStats = useMemo(() => {
        const totalHours = unitsWithStats.reduce(
            (acc, s) => acc + s.hoursStudied,
            0
        );
        const totalStars = unitsWithStats.reduce((acc, s) => acc + s.rating, 0);
        const totalProgress = unitsWithStats.length
            ? Math.round(
                unitsWithStats.reduce((acc, s) => acc + s.progress, 0) /
                unitsWithStats.length
            )
            : 0;
        const completedTopics = unitsWithStats.reduce(
            (acc, s) => acc + s.topicsCompleted,
            0
        );
        return {
            totalHours,
            totalStars,
            totalProgress,
            completedTopics,
            totalTopics: totalTopicsInApp,
        };
    }, [unitsWithStats, totalTopicsInApp]);

    const triage = useMemo(
        () => getTriageCode(overallStats.totalProgress, hasAnyData),
        [overallStats.totalProgress, hasAnyData]
    );

    const handleClosePopup = useCallback(() => {
        setShowTriagePopup(false);
        markTriagePopupShown();
    }, []);

    const handleOpenUnit = useCallback(
        (id: string) => {
            navigate(`/unit/${encodeURIComponent(id)}`);
        },
        [navigate]
    );

    return (
        <div className="fixed inset-0 flex flex-col bg-slate-50 dark:bg-[#0d1117]">
            <AnimatePresence>
                {showTriagePopup && (
                    <TriagePopup triage={triage} onClose={handleClosePopup} />
                )}
            </AnimatePresence>

            <header
                className="shrink-0 flex items-center gap-2 px-2 h-14
                       bg-white dark:bg-[#0d1117]
                    border-0
                       z-30 safe-top"
            >
                <button
                    onClick={handleBack}
                    aria-label="Go back"
                    className="h-10 w-10 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 active:bg-slate-100 dark:active:bg-white/5"
                    style={{ touchAction: "manipulation" }}
                >
                    <ChevronLeft className="h-5 w-5" strokeWidth={2.5} />
                </button>
                <div className="flex-1 min-w-0">
                    <h1 className="text-base font-bold leading-tight truncate text-slate-900 dark:text-white">
                        Study progress
                    </h1>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate tabular-nums">
                        {subjects.length} unit{subjects.length === 1 ? "" : "s"} ·{" "}
                        {overallStats.totalStars} star
                        {overallStats.totalStars === 1 ? "" : "s"} ·{" "}
                        {overallStats.totalHours.toFixed(1)}h
                    </p>
                </div>
                {triage && (
                    <span
                        className={`shrink-0 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-full tabular-nums ${triage.bgColor} ${triage.textColor}`}
                    >
                        {triage.code}
                    </span>
                )}
            </header>

            <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
                <div className="w-full max-w-3xl mx-auto px-4 py-4 pb-24 safe-bottom space-y-3">
                    <StatsGrid triage={triage} stats={overallStats} />

                    <TriageBanner
                        overallProgress={overallStats.totalProgress}
                        hasData={hasAnyData}
                        totalStars={overallStats.totalStars}
                        totalUnits={unitsWithStats.length}
                    />

                    <MetricGuide
                        open={showProgressDescription}
                        onToggle={() => setShowProgressDescription((v) => !v)}
                    />

                    <SimulationAndTriviaSummary user={user} />

                    <div className="flex items-center justify-between px-1 pt-1">
                        <div>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                By unit
                            </p>
                            <h2 className="text-base font-bold text-slate-900 dark:text-white">
                                {subjects.length} tracked unit
                                {subjects.length === 1 ? "" : "s"}
                            </h2>
                        </div>
                        {totalTopicsInApp > 0 && (
                            <span className="text-[10px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400 px-2 py-1 rounded-full tabular-nums">
                                {totalTopicsInApp} total
                            </span>
                        )}
                    </div>

                    {subjects.length > 0 && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2 rounded-xl bg-white dark:bg-[#161b22]">
                            <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                                Key
                            </span>
                            {TRIAGE_LEVELS.map((level) => {
                                const dotClass =
                                    (level.color || "")
                                        .split(" ")[0]
                                        ?.replace(/^text-/, "bg-") || "bg-slate-400";
                                return (
                                    <div
                                        key={level.code}
                                        className="flex items-center gap-1"
                                    >
                                        <span
                                            className={`w-1.5 h-1.5 rounded-full ${dotClass}`}
                                        />
                                        <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                            {level.label}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    <section className="rounded-2xl bg-white dark:bg-[#161b22] overflow-hidden">
                        {subjects.length === 0 && loading ? (
                            <UnitListSkeleton />
                        ) : subjects.length === 0 ? (
                            <EmptyUnits />
                        ) : (
                            <div className="divide-y divide-slate-100 dark:divide-white/[0.04]">
                                {subjects.map((subject) => (
                                    <UnitRow
                                        key={subject.id}
                                        subject={subject}
                                        onOpen={handleOpenUnit}
                                    />
                                ))}
                            </div>
                        )}
                    </section>

                    <div className="pt-2 flex justify-center">
                        <TermsButton />
                    </div>
                </div>
            </main>
        </div>
    );
}