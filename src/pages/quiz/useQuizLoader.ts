// src/pages/quiz/useQuizLoader.ts

import { useEffect, useRef, useState, useCallback } from "react";
import { supabase } from "@/lib/supabaseClient";
import { getCachedPremium, resolveSubscription } from "@/lib/subscription";
import { getUnitOffline, saveUnitOffline, getAnswersOffline } from "@/lib/indexedDb";
import type { Question, QuestionCreator } from "./types";
import { isValidId } from "./utils";
import { TIMER_DURATION } from "./types";

export interface QuizCreatorShape {
    user_id: string;
    name: string | null;
    avatar_url: string | null;
    role: string | null;
    institution: string | null;
    is_verified_contributor: boolean | null;
    contributor_tier: string | null;
    nck_license_verified: boolean | null;
}

export interface LoaderResult {
    questions: Question[];
    setQuestions: React.Dispatch<React.SetStateAction<Question[]>>;
    quizId: string | null;
    quizCreator: QuizCreatorShape | null;
    loading: boolean;
    hydrated: boolean;
    isPremium: boolean;
    totalQuestions: number;
    timerEnd: number | null;
    setTimerEnd: (v: number | null) => void;
    questionsSource: "remote" | "local" | null;
    initialAnswers: Record<string, string>;
}

const CACHE_TTL_MS = 30 * 60 * 1000;

function isCacheFresh(savedAt: number | undefined | null): boolean {
    if (!savedAt) return false;
    return Date.now() - savedAt < CACHE_TTL_MS;
}

const QUESTION_COLS = [
    "id", "quiz_id", "question_text",
    "option_a", "option_b", "option_c", "option_d",
    "correct_answer", "explanation", "additional",
    "course_tag", "created_by",
].join(", ");

// 🔧 FIX: safe JSON parse — never throws
function safeParse<T>(raw: string | null, fallback: T): T {
    if (!raw) return fallback;
    try {
        const parsed = JSON.parse(raw);
        return parsed ?? fallback;
    } catch {
        return fallback;
    }
}

export function useQuizLoader(
    unit: string | null,
    userId: string | undefined
): LoaderResult {
    const [questions, setQuestions] = useState<Question[]>([]);
    const [quizId, setQuizId] = useState<string | null>(null);
    const [quizCreator, setQuizCreator] = useState<QuizCreatorShape | null>(null);
    const [loading, setLoading] = useState(true);
    const [hydrated, setHydrated] = useState(false);
    const [isPremium, setIsPremium] = useState<boolean>(
        () => getCachedPremium(userId) ?? false
    );
    const [totalQuestions, setTotalQuestions] = useState(0);
    const [timerEnd, setTimerEnd] = useState<number | null>(null);
    const [questionsSource, setQuestionsSource] = useState<"remote" | "local" | null>(null);
    const [initialAnswers, setInitialAnswers] = useState<Record<string, string>>({});

    const isMounted = useRef(true);
    useEffect(() => {
        isMounted.current = true;
        return () => { isMounted.current = false; };
    }, []);

    const inFlightRef = useRef(false);

    useEffect(() => {
        setQuestions([]);
        setQuizId(null);
        setQuizCreator(null);
        setLoading(true);
        setHydrated(false);
        setTotalQuestions(0);
        setTimerEnd(null);
        setInitialAnswers({});
        setQuestionsSource(null);
    }, [unit]);

    // 🔧 FIX: unit is now a required arg (no `unit!` non-null assertion)
    const hydrateAnswersAndTimer = useCallback(
        async (currentQuizId: string, finalQuestions: Question[], currentUnit: string) => {
            if (!currentUnit || !currentQuizId) return;

            const validIds = new Set(finalQuestions.map((q) => q.id));

            // 🔧 FIX: every external call is wrapped — nothing can escape
            let offlineSaved: any = null;
            try {
                offlineSaved = await getAnswersOffline(currentUnit);
            } catch (err) {
                console.warn("[QuizPage] getAnswersOffline failed:", err);
            }

            const localRaw = (() => {
                try { return localStorage.getItem(`quiz-${currentQuizId}-answers`); }
                catch { return null; }
            })();
            const localParsed = safeParse<Record<string, string>>(localRaw, {});

            const merged: Record<string, string> = {};
            const allKeys = new Set([
                ...Object.keys(offlineSaved?.answers ?? {}),
                ...Object.keys(localParsed ?? {}),
            ]);
            for (const id of allKeys) {
                if (validIds.has(id)) {
                    merged[id] = localParsed?.[id] ?? offlineSaved?.answers?.[id];
                }
            }

            if (!isMounted.current) return;
            setInitialAnswers(merged);

            try {
                const savedEnd = localStorage.getItem(`quiz-${currentQuizId}-end`);
                if (savedEnd) {
                    setTimerEnd(Number(savedEnd));
                } else {
                    const endTime = Date.now() + TIMER_DURATION;
                    setTimerEnd(endTime);
                    localStorage.setItem(`quiz-${currentQuizId}-end`, endTime.toString());
                }
            } catch (err) {
                console.warn("[QuizPage] timer hydration failed:", err);
                // 🔧 FIX: don't let timer failure kill the page
                setTimerEnd(Date.now() + TIMER_DURATION);
            }
        },
        []
    );

    useEffect(() => {
        let cancelled = false;

        const loadQuiz = async () => {
            if (!unit) return;

            // ── Subscription ──
            if (userId) {
                const cached = getCachedPremium(userId);
                if (cached !== null && !cancelled) setIsPremium(cached);
                try {
                    const snap = await resolveSubscription(userId);
                    if (!cancelled) setIsPremium(snap.isPremium);
                } catch { /* offline */ }
            }

            // ── 1) Cache-first ──
            let cachedUnit: any = null;
            try {
                cachedUnit = await getUnitOffline(unit);
            } catch { /* ignore */ }

            if (cancelled) return;

            if (cachedUnit?.questions?.length) {
                const cachedQuestions: Question[] = cachedUnit.questions;
                const cachedQuizId: string = cachedUnit.quizId;
                const cachedTotal: number =
                    cachedUnit.totalCount ?? cachedQuestions.length;
                const cachedSavedAt: number | undefined = cachedUnit.savedAt;

                setQuestions(cachedQuestions);
                setQuizId(cachedQuizId);
                setTotalQuestions(cachedTotal);
                setQuestionsSource("local");

                // 🔧 FIX: wrap in try/catch — this was the white-screen crash
                if (cachedQuizId && cachedQuestions.length) {
                    try {
                        await hydrateAnswersAndTimer(cachedQuizId, cachedQuestions, unit);
                    } catch (err) {
                        console.warn("[QuizPage] cache-path hydrate failed:", err);
                    }
                }

                if (!cancelled) {
                    setLoading(false);
                    setHydrated(true);
                }

                if (isCacheFresh(cachedSavedAt)) {
                    return;
                }
                // else: fall through to background refetch
            } else {
                setLoading(true);
            }

            // ── 4) Network path ──
            const isOnline = typeof navigator !== "undefined" && navigator.onLine;

            if (!isOnline) {
                if (!cancelled) {
                    setLoading(false);
                    setHydrated(true);
                }
                return;
            }

            if (inFlightRef.current) return;
            inFlightRef.current = true;

            try {
                const { data: quiz, error: quizError } = await supabase
                    .from("quizzes")
                    .select(`
                        id, title, created_by,
                        profiles:created_by (
                            user_id, name, avatar_url, role, institution,
                            is_verified_contributor, contributor_tier, nck_license_verified
                        )
                    `)
                    .eq("unit", unit)
                    .single();

                let finalQuestions: Question[] = [];
                let currentQuizId: string | null = null;
                let source: "remote" | "local" = "local";
                let remoteTotal = 0;

                if (quiz && !quizError && isValidId(quiz.id)) {
                    currentQuizId = quiz.id;

                    if (!cancelled && quiz.profiles) {
                        setQuizCreator({
                            user_id: quiz.created_by ?? "",
                            name: quiz.profiles.name ?? null,
                            avatar_url: quiz.profiles.avatar_url ?? null,
                            role: quiz.profiles.role ?? null,
                            institution: quiz.profiles.institution ?? null,
                            is_verified_contributor: quiz.profiles.is_verified_contributor ?? null,
                            contributor_tier: quiz.profiles.contributor_tier ?? null,
                            nck_license_verified: quiz.profiles.nck_license_verified ?? null,
                        });
                    }

                    const { data: quizQuestions, error: qError } = await supabase
                        .from("quiz_questions")
                        .select(QUESTION_COLS)
                        .eq("quiz_id", quiz.id)
                        .order("created_at", { ascending: true });

                    if (!cancelled && !qError && quizQuestions?.length) {
                        finalQuestions = quizQuestions.map((q: any) => ({
                            ...q,
                            quiz_id: quiz.id,
                        })) as Question[];
                        remoteTotal = finalQuestions.length;
                        source = "remote";
                    }
                }

                if (!cancelled && finalQuestions.length) {
                    setQuestions(finalQuestions);
                    setQuestionsSource(source);
                }
                if (!cancelled && currentQuizId) setQuizId(currentQuizId);
                if (!cancelled && remoteTotal > 0) setTotalQuestions(remoteTotal);

                if (source === "remote" && currentQuizId && finalQuestions.length) {
                    saveUnitOffline({
                        unitId: unit,
                        quizId: currentQuizId,
                        questions: finalQuestions,
                        savedAt: Date.now(),
                        totalCount: remoteTotal,
                    }).catch((err) => console.warn("[QuizPage] saveUnitOffline:", err));
                }

                if (!cancelled && finalQuestions.length) {
                    const authorIds = Array.from(
                        new Set(
                            finalQuestions
                                .map((q) => q.created_by)
                                .filter((id): id is string => isValidId(id))
                        )
                    );
                    if (authorIds.length > 0) {
                        try {
                            const { data: profiles } = await supabase
                                .from("profiles")
                                .select(
                                    "user_id, name, avatar_url, role, is_verified_contributor, contributor_tier, nck_license_verified"
                                )
                                .in("user_id", authorIds);

                            if (profiles && !cancelled) {
                                const byId = new Map<string, QuestionCreator>();
                                for (const p of profiles) {
                                    byId.set(p.user_id, {
                                        user_id: p.user_id,
                                        name: p.name ?? null,
                                        avatar_url: p.avatar_url ?? null,
                                        role: p.role ?? null,
                                        is_verified_contributor: p.is_verified_contributor ?? null,
                                        contributor_tier: p.contributor_tier ?? null,
                                        nck_license_verified: p.nck_license_verified ?? null,
                                    });
                                }
                                setQuestions((prev) =>
                                    prev.map((q) => ({
                                        ...q,
                                        creator: q.created_by
                                            ? byId.get(q.created_by) ?? null
                                            : null,
                                    }))
                                );
                            }
                        } catch (err) {
                            console.warn("[QuizPage] author hydration failed:", err);
                        }
                    }
                }

                // 🔧 FIX: same try/catch protection here
                if (currentQuizId && finalQuestions.length) {
                    try {
                        await hydrateAnswersAndTimer(currentQuizId, finalQuestions, unit);
                    } catch (err) {
                        console.warn("[QuizPage] remote-path hydrate failed:", err);
                    }
                }

                if (!cancelled) {
                    setLoading(false);
                    setHydrated(true);
                }
            } catch (err) {
                console.warn("[QuizPage] online fetch failed:", err);

                if (!cancelled && questions.length === 0) {
                    try {
                        const offlineUnit = await getUnitOffline(unit);
                        if (offlineUnit?.questions?.length) {
                            setQuestions(offlineUnit.questions);
                            setQuizId(offlineUnit.quizId);
                            setTotalQuestions(
                                offlineUnit.totalCount ?? offlineUnit.questions.length
                            );
                            setQuestionsSource("local");

                            if (offlineUnit.quizId && offlineUnit.questions.length) {
                                try {
                                    await hydrateAnswersAndTimer(
                                        offlineUnit.quizId,
                                        offlineUnit.questions,
                                        unit
                                    );
                                } catch (e) {
                                    console.warn("[QuizPage] fallback hydrate failed:", e);
                                }
                            }
                        }
                    } catch (e) {
                        console.warn("[QuizPage] fallback cache read failed:", e);
                    }
                }

                if (!cancelled) {
                    setLoading(false);
                    setHydrated(true);
                }
            } finally {
                inFlightRef.current = false;
            }
        };

        loadQuiz();
        return () => { cancelled = true; };
    }, [unit, userId, hydrateAnswersAndTimer]);

    return {
        questions, setQuestions, quizId, quizCreator,
        loading, hydrated, isPremium, totalQuestions,
        timerEnd, setTimerEnd, questionsSource, initialAnswers,
    };
}