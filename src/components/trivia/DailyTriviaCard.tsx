"use client";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { supabase } from "@/lib/supabaseClient";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Timer, Target } from "lucide-react";
import confetti from "canvas-confetti";
import { playSound } from "@/lib/soundManager";
import { useNavigate } from "react-router-dom";
import { UserProfileModal } from "@/components/UserProfileModal";
import { useToast } from "@/components/ui/use-toast";
import OfflineLottie from "@/components/OfflineLottie";
import { pushTriviaWidget } from "@/lib/widgetBridge";

import type { TriviaQuestion, TopStudent, ReactionType } from "./types";
import { CACHE_DURATION, REACTION_DEBOUNCE } from "./types";
import {
    readCacheAny,
    writeCache,
    isCacheFresh,
    readQuestionsCache,
    writeQuestionsCache,
    readAttemptCache,
    writeAttemptCache,
    readReactionsCache,
    writeReactionsCache,
    cleanOldTriviaCache,
} from "./cache";
import {
    fetchDailyQuestions,
    fetchMyAttempt,
    saveAttempt,
    fetchTodayAttemptCount,
    fetchTopStudents,
    fetchReactionsForDate,
    toggleReactionDb,
} from "./api";
import { TriviaQuestionCard } from "./TriviaQuestionCard";
import { LeaderboardCard } from "./LeaderboardCard";
import { TriviaResults } from "./TriviaResults";

// ── EMPTY STATE ───────────────────────────────────────────────
const TriviaEmptyState = ({
    isOffline,
    onRetry,
}: {
    isOffline: boolean;
    onRetry: () => void;
}) => (
    <div className="w-full min-h-[320px] flex flex-col items-center justify-center px-4 py-8 text-center">
        <div className="w-full max-w-[180px] mx-auto">
            <OfflineLottie />
        </div>
        <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-white">
            {isOffline ? "You're offline" : "No questions loaded yet"}
        </h3>
        <p className="mt-1 text-[12px] text-muted-foreground leading-snug max-w-[34ch]">
            {isOffline
                ? "Daily trivia needs an internet connection. Reconnect to play today's challenge."
                : "Today's questions haven't loaded. Tap try again."}
        </p>
        <div className="mt-5 w-full max-w-[280px] space-y-2">
            <button
                onClick={onRetry}
                className="w-full h-11 rounded-xl bg-blue-600 text-white text-[13px] font-bold active:scale-[0.98] transition-transform"
                style={{ touchAction: "manipulation" }}
            >
                {isOffline ? "Try again (may fail)" : "Try again"}
            </button>
            <a
                href="https://wa.me/254704473503"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-10 rounded-xl bg-muted text-foreground text-[13px] font-semibold flex items-center justify-center active:scale-[0.98] transition-transform"
            >
                Report on WhatsApp
            </a>
        </div>
    </div>
);

export const DailyTriviaCard = () => {
    const navigate = useNavigate();
    const { toast } = useToast();
    const [selfUserId, setSelfUserId] = useState<string | null>(null);

    // Refs
    const isMounted = useRef(true);
    const isFetchingQuestions = useRef(false);
    const isFetchingTop = useRef(false);
    const lastReactionTime = useRef<number>(0);
    const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);
    const confettiIntervalRef = useRef<NodeJS.Timeout | null>(null);
    const autoSubmitTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const timeWarningShownRef = useRef(false);

    const [today, setToday] = useState<string>(() =>
        new Date().toISOString().slice(0, 10)
    );
    const QUIZ_ID = today;

    const [isOffline, setIsOffline] = useState<boolean>(() =>
        typeof navigator !== "undefined" ? !navigator.onLine : false
    );

    const [questions, setQuestions] = useState<TriviaQuestion[]>(
        () => readQuestionsCache(today) ?? []
    );
    const [answers, setAnswers] = useState<Record<string, string>>({});
    const [currentIndex, setCurrentIndex] = useState(0);
    const [started, setStarted] = useState(false);
    const [completed, setCompleted] = useState(false);
    const [timer, setTimer] = useState(5 * 60);
    const [loading, setLoading] = useState<boolean>(() => {
        if (typeof window === "undefined") return true;
        return readQuestionsCache(today) === null;
    });

    // Leaderboard + reactions
    const [topStudents, setTopStudents] = useState<TopStudent[]>(
        () => readCacheAny<TopStudent[]>(`trivia_top_${today}`) ?? []
    );
    const [reactions, setReactions] = useState<
        Record<string, { like: number; fire: number; clap: number }>
    >(() => readReactionsCache(today)?.counts ?? {});
    const [myReactions, setMyReactions] = useState<Record<string, string[]>>(
        () => readReactionsCache(today)?.mine ?? {}
    );

    // Attempt
    const initialAttempt =
        typeof window !== "undefined" ? readAttemptCache(today) : null;
    const [attemptedToday, setAttemptedToday] = useState(!!initialAttempt);
    const [timeUsedToday, setTimeUsedToday] = useState<number | null>(
        initialAttempt ? initialAttempt.time_used : null
    );
    const [savedScore, setSavedScore] = useState<{
        correct_answers: number;
        total_questions: number;
    } | null>(
        initialAttempt
            ? {
                correct_answers: initialAttempt.correct_answers,
                total_questions: initialAttempt.total_questions,
            }
            : null
    );
    const [initialCompleted] = useState(!!initialAttempt);

    const startTimeRef = useRef<number>(0);
    const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
    const [topLoading, setTopLoading] = useState(() => {
        if (typeof window === "undefined") return true;
        const raw = localStorage.getItem(`trivia_top_${today}`);
        if (!raw) return true;
        try {
            const parsed = JSON.parse(raw);
            const age = Date.now() - (parsed.timestamp ?? 0);
            if (age > CACHE_DURATION) {
                return Array.isArray(parsed.data)
                    ? parsed.data.length === 0
                    : true;
            }
            return false;
        } catch {
            return true;
        }
    });
    const [showTimeWarning, setShowTimeWarning] = useState(false);
    const [autoSubmitCountdown, setAutoSubmitCountdown] = useState<
        number | null
    >(null);

    // Count of students who attempted today (shown inside question card)
    const [attemptsToday, setAttemptsToday] = useState(0);

    const currentQuestion = questions[currentIndex];

    useEffect(() => {
        if (initialCompleted && !completed) {
            setCompleted(true);
            setAttemptedToday(true);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const scorePercentage = useMemo(
        () =>
            savedScore
                ? Math.round(
                    (savedScore.correct_answers / savedScore.total_questions) *
                    100
                )
                : 0,
        [savedScore]
    );

    const timePercentage = useMemo(
        () => (timeUsedToday ? Math.min((timeUsedToday / 300) * 100, 100) : 0),
        [timeUsedToday]
    );

    const motivationalMessage = useMemo(() => {
        if (scorePercentage === 100)
            return "🔥 Incredible! You aced it today! Absolute perfection.";
        if (scorePercentage >= 80)
            return "💪 Great job! You're getting stronger every day!";
        if (scorePercentage >= 50)
            return "🙂 Nice work! Keep practicing and you'll improve!";
        if (scorePercentage < 50 && scorePercentage > 0)
            return "👍 Good effort! Remember, every answer helps you learn more!";
        return "";
    }, [scorePercentage]);

    // ── Auth ────────────────────────────────────────────────
    useEffect(() => {
        isMounted.current = true;
        supabase.auth.getSession().then(({ data }) => {
            const id = data?.session?.user?.id;
            if (id && isMounted.current) setSelfUserId(id);
        });
        return () => {
            isMounted.current = false;
            if (timerIntervalRef.current)
                clearInterval(timerIntervalRef.current);
            if (confettiIntervalRef.current)
                clearInterval(confettiIntervalRef.current);
            if (autoSubmitTimeoutRef.current)
                clearTimeout(autoSubmitTimeoutRef.current);
        };
    }, []);

    // ── Online/offline ──────────────────────────────────────
    useEffect(() => {
        const handleOnline = () => setIsOffline(false);
        const handleOffline = () => setIsOffline(true);
        window.addEventListener("online", handleOnline);
        window.addEventListener("offline", handleOffline);
        return () => {
            window.removeEventListener("online", handleOnline);
            window.removeEventListener("offline", handleOffline);
        };
    }, []);

    const formatTimeReadable = useCallback((sec: number) => {
        const minutes = Math.floor(sec / 60);
        const seconds = sec % 60;
        const minText =
            minutes > 0 ? `${minutes} minute${minutes > 1 ? "s" : ""}` : "";
        const secText =
            seconds > 0
                ? `${seconds} second${seconds > 1 ? "s" : ""}`
                : "";
        return [minText, secText].filter(Boolean).join(" and ");
    }, []);

    // ── Midnight rollover ───────────────────────────────────
    useEffect(() => {
        const check = () => {
            const now = new Date().toISOString().slice(0, 10);
            if (now !== today) setToday(now);
        };
        const interval = setInterval(check, 60_000);
        window.addEventListener("focus", check);
        document.addEventListener("visibilitychange", check);
        return () => {
            clearInterval(interval);
            window.removeEventListener("focus", check);
            document.removeEventListener("visibilitychange", check);
        };
    }, [today]);

    // ── Questions loader ────────────────────────────────────
    useEffect(() => {
        let cancelled = false;

        const cached = readQuestionsCache(today);
        if (cached) {
            if (isMounted.current) {
                setQuestions(cached);
                setLoading(false);
            }
            return;
        }

        if (isFetchingQuestions.current) return;
        isFetchingQuestions.current = true;
        if (isMounted.current) setLoading(true);

        (async () => {
            try {
                const data = await fetchDailyQuestions(today, 15);
                if (cancelled || !isMounted.current) return;
                if (data.length > 0) {
                    setQuestions(data);
                    writeQuestionsCache(today, data);
                } else {
                    setQuestions([]);
                }
            } catch (err) {
                console.error("❌ Trivia fetch failed:", err);
                if (isMounted.current) setQuestions([]);
            } finally {
                if (isMounted.current) setLoading(false);
                isFetchingQuestions.current = false;
            }
        })();

        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [today]);

    // ── Attempt checker ─────────────────────────────────────
    useEffect(() => {
        let cancelled = false;
        if (!selfUserId || attemptedToday) return;
        (async () => {
            try {
                const myAttempt = await fetchMyAttempt(selfUserId, today);
                if (cancelled || !isMounted.current || !myAttempt) return;
                setSavedScore({
                    correct_answers: myAttempt.correct_answers,
                    total_questions: myAttempt.total_questions,
                });
                setTimeUsedToday(myAttempt.time_used);
                setAttemptedToday(true);
                setCompleted(true);
                writeAttemptCache(today, myAttempt);
            } catch {
                /* offline or network error — non-fatal */
            }
        })();
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [today, selfUserId]);

    // ── Leaderboard fetch ───────────────────────────────────
    const fetchTop = useCallback(async () => {
        if (!isMounted.current || isFetchingTop.current) return;

        const cacheKey = `trivia_top_${today}`;
        const cached = readCacheAny<TopStudent[]>(cacheKey);
        if (Array.isArray(cached)) {
            if (isMounted.current) {
                setTopStudents(cached);
                if (cached.length > 0 || isCacheFresh(cacheKey)) {
                    setTopLoading(false);
                }
            }
        }

        if (isCacheFresh(cacheKey)) {
            isFetchingTop.current = false;
            setTopLoading(false);
            return;
        }

        isFetchingTop.current = true;

        try {
            const data = await fetchTopStudents(today);
            if (!isMounted.current) return;
            setTopStudents(data);
            writeCache(cacheKey, data);
        } catch (err) {
            console.error("❌ Leaderboard fetch failed:", err);
        } finally {
            isFetchingTop.current = false;
            if (isMounted.current) setTopLoading(false);
        }
    }, [today]);

    // ── Reactions fetch ─────────────────────────────────────
    const fetchReactions = useCallback(async () => {
        if (!isMounted.current || !selfUserId) return;
        try {
            const { counts, mine } = await fetchReactionsForDate(
                today,
                selfUserId
            );
            if (!isMounted.current) return;
            setReactions(counts);
            setMyReactions(mine);
            writeReactionsCache(today, counts, mine);
        } catch (err) {
            console.error("❌ Reactions fetch failed (non-critical):", err);
        }
    }, [today, selfUserId]);

    useEffect(() => {
        fetchTop();
        const handleFocus = () => fetchTop();
        window.addEventListener("focus", handleFocus);
        return () => window.removeEventListener("focus", handleFocus);
    }, [fetchTop]);

    useEffect(() => {
        fetchReactions();
    }, [fetchReactions]);

    useEffect(() => {
        const handleOnline = () => {
            fetchTop();
            fetchReactions();
        };
        window.addEventListener("online", handleOnline);
        return () => window.removeEventListener("online", handleOnline);
    }, [fetchTop, fetchReactions]);

    // ── Attempts-today count ────────────────────────────────
    const refreshAttemptsToday = useCallback(async () => {
        const c = await fetchTodayAttemptCount(today);
        if (isMounted.current) setAttemptsToday(c);
    }, [today]);

    useEffect(() => {
        refreshAttemptsToday();
    }, [refreshAttemptsToday]);

    // ── Cache janitor ───────────────────────────────────────
    useEffect(() => {
        cleanOldTriviaCache(today);
    }, [today]);

    // ── Push trivia status to home-screen widget ────────────
    useEffect(() => {
        if (loading) return;

        const todayKey = `trivia_widget_${today}`;
        const lastPushed = localStorage.getItem(todayKey);

        let title = "Daily MindRush";
        let body = `${questions.length} questions ready`;
        let sub = "Tap to play";

        if (attemptedToday && savedScore) {
            const pct = Math.round(
                (savedScore.correct_answers / savedScore.total_questions) * 100
            );
            title = "✓ Completed today";
            body = `${savedScore.correct_answers}/${savedScore.total_questions}  (${pct}%)`;
            sub = "Come back tomorrow";
        } else if (questions.length === 0) {
            title = "Daily MindRush";
            body = "Loading…";
            sub = "";
        } else if (started) {
            title = "In progress";
            body = `Q ${currentIndex + 1}/${questions.length}`;
            sub = "Keep going!";
        }

        const payload = JSON.stringify({ title, body, sub });
        if (lastPushed !== payload) {
            localStorage.setItem(todayKey, payload);
            pushTriviaWidget({ title, body, sub });
        }
    }, [
        loading,
        questions.length,
        attemptedToday,
        savedScore,
        started,
        currentIndex,
        today,
    ]);

    // ── Timer + auto-submit ─────────────────────────────────
    useEffect(() => {
        if (!started || completed) {
            if (timerIntervalRef.current) {
                clearInterval(timerIntervalRef.current);
                timerIntervalRef.current = null;
            }
            if (autoSubmitTimeoutRef.current) {
                clearTimeout(autoSubmitTimeoutRef.current);
                autoSubmitTimeoutRef.current = null;
            }
            return;
        }

        timerIntervalRef.current = setInterval(() => {
            setTimer((t) => {
                const newTime = t - 1;

                if (newTime === 60 && !timeWarningShownRef.current) {
                    timeWarningShownRef.current = true;
                    setShowTimeWarning(true);
                    playSound("notification");
                }

                if (newTime === 10) {
                    if (autoSubmitTimeoutRef.current)
                        clearTimeout(autoSubmitTimeoutRef.current);
                    setAutoSubmitCountdown(10);
                    autoSubmitTimeoutRef.current = setTimeout(() => {
                        if (isMounted.current && !completed) {
                            toast({
                                title: "⏰ Time's Up!",
                                description:
                                    "Auto-submitting your answers. Work on your speed to get better and come back tomorrow!",
                                variant: "destructive",
                            });
                            finishTrivia();
                        }
                    }, 10000);
                }

                if (
                    newTime < 10 &&
                    newTime > 0 &&
                    autoSubmitCountdown !== null
                ) {
                    setAutoSubmitCountdown(newTime);
                }

                if (newTime <= 0) {
                    if (timerIntervalRef.current)
                        clearInterval(timerIntervalRef.current);
                    if (!completed) finishTrivia();
                    return 0;
                }
                return newTime;
            });
        }, 1000);

        return () => {
            if (timerIntervalRef.current) {
                clearInterval(timerIntervalRef.current);
                timerIntervalRef.current = null;
            }
            if (autoSubmitTimeoutRef.current) {
                clearTimeout(autoSubmitTimeoutRef.current);
                autoSubmitTimeoutRef.current = null;
            }
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [started, completed, toast]);

    const shareOnWhatsApp = useCallback(() => {
        const appUrl = window.location.origin;
        const message = encodeURIComponent(
            `I just completed today's Medrae Daily MindRush! 🧠🎉\nCare begins with love.\nCheck out Medrae here: ${appUrl}`
        );
        window.open(`https://wa.me/?text=${message}`, "_blank");
    }, []);

    // ── Reaction confetti ───────────────────────────────────
    const reactionBurst = useCallback((emoji: ReactionType) => {
        playSound("ui-tap");
        const config = {
            like: { color: "#3b82f6" },
            fire: { color: "#f97316" },
            clap: { color: "#22c55e" },
        };
        const selected = config[emoji];

        requestAnimationFrame(() => {
            confetti({
                particleCount: 28,
                spread: 90,
                startVelocity: 28,
                gravity: 1.1,
                scalar: 1,
                ticks: 90,
                origin: { y: 0.85 },
                colors: [selected.color],
            });
        });
        setTimeout(() => {
            requestAnimationFrame(() => {
                confetti({
                    particleCount: 18,
                    spread: 70,
                    startVelocity: 22,
                    gravity: 1.2,
                    scalar: 0.9,
                    ticks: 80,
                    origin: { y: 0.85 },
                    colors: [selected.color],
                });
            });
        }, 120);
    }, []);

    // ── Toggle reaction ─────────────────────────────────────
    const toggleReaction = useCallback(
        async (targetUserId: string, reaction: ReactionType) => {
            if (!selfUserId) return;
            const now = Date.now();
            if (now - lastReactionTime.current < REACTION_DEBOUNCE) return;
            lastReactionTime.current = now;

            const todayString = today;
            const alreadyReacted =
                myReactions[targetUserId]?.includes(reaction) || false;

            let nextMine: Record<string, string[]> = {};
            let nextCounts: Record<
                string,
                { like: number; fire: number; clap: number }
            > = {};

            setMyReactions((prev) => {
                const current = prev[targetUserId] || [];
                const next = alreadyReacted
                    ? {
                        ...prev,
                        [targetUserId]: current.filter(
                            (r) => r !== reaction
                        ),
                    }
                    : {
                        ...prev,
                        [targetUserId]: [
                            ...new Set([...current, reaction]),
                        ],
                    };
                nextMine = next;
                return next;
            });

            setReactions((prev) => {
                const current = prev[targetUserId] || {
                    like: 0,
                    fire: 0,
                    clap: 0,
                };
                const delta = alreadyReacted ? -1 : 1;
                const next = {
                    ...prev,
                    [targetUserId]: {
                        ...current,
                        [reaction]: Math.max(
                            (current[reaction] || 0) + delta,
                            0
                        ),
                    },
                };
                nextCounts = next;
                return next;
            });

            writeReactionsCache(today, nextCounts, nextMine);

            try {
                const { error } = await toggleReactionDb({
                    selfUserId,
                    targetUserId,
                    reaction,
                    date: todayString,
                    alreadyReacted,
                });
                if (error) throw error;
            } catch (error) {
                console.error("Reaction failed:", error);

                let rolledMine: Record<string, string[]> = {};
                let rolledCounts: Record<
                    string,
                    { like: number; fire: number; clap: number }
                > = {};

                setMyReactions((prev) => {
                    const current = prev[targetUserId] || [];
                    const next = alreadyReacted
                        ? {
                            ...prev,
                            [targetUserId]: [...current, reaction],
                        }
                        : {
                            ...prev,
                            [targetUserId]: current.filter(
                                (r) => r !== reaction
                            ),
                        };
                    rolledMine = next;
                    return next;
                });
                setReactions((prev) => {
                    const current = prev[targetUserId] || {
                        like: 0,
                        fire: 0,
                        clap: 0,
                    };
                    const delta = alreadyReacted ? 1 : -1;
                    const next = {
                        ...prev,
                        [targetUserId]: {
                            ...current,
                            [reaction]: Math.max(
                                (current[reaction] || 0) + delta,
                                0
                            ),
                        },
                    };
                    rolledCounts = next;
                    return next;
                });

                writeReactionsCache(today, rolledCounts, rolledMine);
            }
        },
        [selfUserId, today, myReactions]
    );

    const answerQuestion = useCallback(
        (questionId: string, letter: string) => {
            if (!started || completed) return;
            setAnswers((prev) => ({ ...prev, [questionId]: letter }));

            if (currentIndex === questions.length - 1) {
                finishTrivia();
            } else {
                setCurrentIndex((i) => i + 1);
            }
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [started, completed, currentIndex, questions.length]
    );

    const finishTrivia = useCallback(async () => {
        if (!selfUserId || questions.length === 0) return;

        const correctCount = questions.reduce(
            (acc, q) => acc + (answers[q.id] === q.correct_answer ? 1 : 0),
            0
        );
        const timeUsed = Math.floor((Date.now() - startTimeRef.current) / 1000);

        writeAttemptCache(today, {
            correct_answers: correctCount,
            total_questions: questions.length,
            time_used: timeUsed,
        });

        const { error } = await saveAttempt({
            userId: selfUserId,
            quizId: QUIZ_ID,
            date: today,
            correct: correctCount,
            total: questions.length,
            timeUsed,
        });

        if (!error) fetchTop();
        refreshAttemptsToday();

        if (isMounted.current) {
            setSavedScore({
                correct_answers: correctCount,
                total_questions: questions.length,
            });
            setTimeUsedToday(timeUsed);
            setCompleted(true);
            setStarted(false);
            setAttemptedToday(true);
            setShowTimeWarning(false);
            setAutoSubmitCountdown(null);

            playSound("trivia-finish", false);

            setTimeout(() => {
                const duration = 3000;
                const animationEnd = Date.now() + duration;
                if (confettiIntervalRef.current)
                    clearInterval(confettiIntervalRef.current);
                confettiIntervalRef.current = setInterval(() => {
                    if (Date.now() >= animationEnd) {
                        if (confettiIntervalRef.current)
                            clearInterval(confettiIntervalRef.current);
                        return;
                    }
                    requestAnimationFrame(() => {
                        confetti({
                            particleCount: 15,
                            spread: 600,
                            startVelocity: 20,
                            ticks: 120,
                            origin: {
                                x: Math.random(),
                                y: Math.random() * 0.3,
                            },
                        });
                    });
                }, 100);
            }, 100);
        }
    }, [selfUserId, questions, answers, QUIZ_ID, today, fetchTop, refreshAttemptsToday]);

    const startTrivia = useCallback(() => {
        timeWarningShownRef.current = false;
        setStarted(true);
        setCompleted(false);
        setCurrentIndex(0);
        setAnswers({});
        setTimer(5 * 60);
        setShowTimeWarning(false);
        setAutoSubmitCountdown(null);
        startTimeRef.current = Date.now();
        playSound("start");
        if (navigator.vibrate) navigator.vibrate(200);
    }, []);

    const fmt = useCallback(
        (sec: number) =>
            `${Math.floor(sec / 60)
                .toString()
                .padStart(2, "0")}:${(sec % 60).toString().padStart(2, "0")}`,
        []
    );

    const retryQuestions = useCallback(async () => {
        if (isFetchingQuestions.current) return;
        isFetchingQuestions.current = true;
        if (isMounted.current) setLoading(true);
        try {
            const data = await fetchDailyQuestions(today, 15);
            if (data.length > 0 && isMounted.current) {
                setQuestions(data);
                writeQuestionsCache(today, data);
            } else if (isMounted.current) {
                setQuestions([]);
            }
        } finally {
            if (isMounted.current) setLoading(false);
            isFetchingQuestions.current = false;
        }
    }, [today]);

    return (
        <div className="relative select-none overflow-x-hidden">
            <Card className="overflow-hidden relative bg-white dark:bg-background mt-0">
                {(started || completed) && (
                    <CardHeader className="bg-blue-50 dark:bg-muted/30 pb-3">
                        {started ? (
                            <div className="flex items-center justify-between flex-wrap gap-2">
                                <span className="font-mono flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
                                    <Timer className="w-4 h-4 text-blue-600" />
                                    {fmt(timer)}
                                    {autoSubmitCountdown !== null &&
                                        autoSubmitCountdown > 0 && (
                                            <span className="text-red-600 dark:text-red-400 font-bold animate-pulse">
                                                ⚠️ {autoSubmitCountdown}s
                                            </span>
                                        )}
                                </span>
                                <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                                    Q{currentIndex + 1} / {questions.length}
                                </span>
                            </div>
                        ) : (
                            <div className="flex items-center gap-2">
                                <Target className="w-4 h-4 text-emerald-600" />
                                <CardTitle className="text-sm font-bold text-slate-700 dark:text-slate-200">
                                    Today's attempt recorded
                                </CardTitle>
                            </div>
                        )}
                    </CardHeader>
                )}

                <CardContent className="p-1">
                    {loading ? (
                        <div className="flex justify-center items-center py-12">
                            <div className="w-8 h-8 border-3 border-blue-500 border-t-transparent rounded-full animate-spin" />
                        </div>
                    ) : completed && savedScore ? null : questions.length === 0 ? (
                        <TriviaEmptyState
                            isOffline={isOffline}
                            onRetry={retryQuestions}
                        />
                    ) : !completed ? (
                        <TriviaQuestionCard
                            question={currentQuestion}
                            questionIndex={currentIndex}
                            totalQuestions={questions.length}
                            answers={answers}
                            started={started}
                            completed={completed}
                            showTimeWarning={showTimeWarning}
                            timeLeft={timer}
                            onDismissWarning={() => setShowTimeWarning(false)}
                            onAnswer={answerQuestion}
                            attemptsToday={attemptsToday}
                        />
                    ) : null}

                    {/* Leaderboard — title hidden; only Lottie fallback when empty */}
                    <LeaderboardCard
                        students={topStudents}
                        loading={topLoading}
                        reactions={reactions}
                        myReactions={myReactions}
                        toggleReaction={toggleReaction}
                        reactionBurst={reactionBurst}
                        formatTimeReadable={formatTimeReadable}
                        onSelect={setSelectedUserId}
                    />

                    {!started && !completed && (
                        <div className="mt-2 flex flex-col items-center justify-center gap-1">
                            <div className="flex items-center justify-center gap-3">
                                <Badge
                                    variant="secondary"
                                    className="h-11 px-5 rounded-xl text-sm font-bold flex items-center justify-center"
                                >
                                    {questions.length} Questions
                                </Badge>
                                <Button
                                    className="px-8 h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm"
                                    disabled={
                                        loading ||
                                        attemptedToday ||
                                        !selfUserId ||
                                        questions.length === 0 ||
                                        isOffline
                                    }
                                    onClick={startTrivia}
                                >
                                    {attemptedToday
                                        ? "Already Completed Today"
                                        : "Start Daily Trivia"}
                                </Button>
                            </div>
                            {isOffline && questions.length > 0 && (
                                <p className="text-[11px] text-muted-foreground mt-1">
                                    You're offline — reconnect to play today's
                                    challenge.
                                </p>
                            )}
                        </div>
                    )}

                    {started && !completed && (
                        <Button className="w-full mt-4" disabled variant="outline">
                            Trivia in Progress...
                        </Button>
                    )}

                    {/* ── RESULTS SCREEN (extracted) ─────────────────── */}
                    {completed && savedScore && (
                        <TriviaResults
                            correct={savedScore.correct_answers}
                            total={savedScore.total_questions}
                            timeUsed={timeUsedToday}
                            scorePercentage={scorePercentage}
                            timePercentage={timePercentage}
                            motivationalMessage={motivationalMessage}
                            onExploreQuizzes={() => navigate("/Medrae-quizzes")}
                        />
                    )}

                    <div className="flex justify-center">
                        <Button
                            variant="ghost"
                            className="flex items-center justify-center gap-2 px-3 py-2 mt-4 rounded-full transition-transform duration-300 ease-in-out hover:scale-105 hover:bg-transparent"
                            onClick={shareOnWhatsApp}
                            title="Share on WhatsApp"
                        >
                            <svg
                                role="img"
                                viewBox="0 0 24 24"
                                xmlns="http://www.w3.org/2000/svg"
                                style={{ width: "28px", height: "28px" }}
                            >
                                <title>WhatsApp</title>
                                <path
                                    fill="#25D366"
                                    d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"
                                />
                            </svg>
                            <span className="text-sm">Invite a Friend</span>
                        </Button>
                    </div>
                    <UserProfileModal
                        userId={selectedUserId}
                        onClose={() => setSelectedUserId(null)}
                    />
                </CardContent>
            </Card>
        </div>
    );
};