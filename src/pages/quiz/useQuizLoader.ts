// src/pages/quiz/useQuizLoader.ts

import { useEffect, useState } from "react";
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

    // Reset when unit changes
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

    useEffect(() => {
        let cancelled = false;

        const loadQuiz = async () => {
            if (!unit) return;
            setLoading(true);

            // Subscription
            if (userId) {
                const cached = getCachedPremium(userId);
                if (cached !== null && !cancelled) setIsPremium(cached);
                try {
                    const snap = await resolveSubscription(userId);
                    if (!cancelled) setIsPremium(snap.isPremium);
                } catch { /* offline */ }
            }

            const isOnline = typeof navigator !== "undefined" && navigator.onLine;
            let finalQuestions: Question[] = [];
            let currentQuizId: string | null = null;
            let source: "remote" | "local" = "local";
            let remoteTotal = 0;

            if (isOnline) {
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
                            .select("*")
                            .eq("quiz_id", quiz.id)
                            .order("created_at", { ascending: true });

                        if (!cancelled && !qError && quizQuestions?.length) {
                            finalQuestions = quizQuestions.map((q: any) => ({
                                ...q,
                                quiz_id: quiz.id,
                            }));
                            remoteTotal = finalQuestions.length;
                            source = "remote";
                        }
                    }
                } catch (err) {
                    console.warn("[QuizPage] online fetch failed:", err);
                    const offlineUnit = await getUnitOffline(unit);
                    if (offlineUnit?.questions?.length) {
                        finalQuestions = offlineUnit.questions;
                        currentQuizId = offlineUnit.quizId;
                        remoteTotal = offlineUnit.totalCount ?? finalQuestions.length;
                        source = "local";
                    }
                }

                if (source === "remote" && currentQuizId && finalQuestions.length) {
                    saveUnitOffline({
                        unitId: unit,
                        quizId: currentQuizId,
                        questions: finalQuestions,
                        savedAt: Date.now(),
                        totalCount: remoteTotal,
                    }).catch((err) => console.warn("[QuizPage] saveUnitOffline:", err));
                }
            } else {
                const offlineUnit = await getUnitOffline(unit);
                if (offlineUnit?.questions?.length) {
                    finalQuestions = offlineUnit.questions;
                    currentQuizId = offlineUnit.quizId;
                    remoteTotal = offlineUnit.totalCount ?? finalQuestions.length;
                    source = "local";
                }
            }

            if (!cancelled) {
                if (finalQuestions.length) {
                    setQuestions(finalQuestions);
                    setQuestionsSource(source);
                }
                if (currentQuizId) setQuizId(currentQuizId);
                if (remoteTotal > 0) setTotalQuestions(remoteTotal);
            }

            // Hydrate per-question authors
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
                            .select("user_id, name, avatar_url, role, is_verified_contributor, contributor_tier, nck_license_verified")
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
                                    creator: q.created_by ? byId.get(q.created_by) ?? null : null,
                                }))
                            );
                        }
                    } catch (err) {
                        console.warn("[QuizPage] author hydration failed:", err);
                    }
                }
            }

            // Restore answers + timer
            if (currentQuizId && finalQuestions.length) {
                const validIds = new Set(finalQuestions.map((q) => q.id));
                const offlineSaved = await getAnswersOffline(unit);
                const localRaw = localStorage.getItem(`quiz-${currentQuizId}-answers`);
                const localParsed: Record<string, string> = localRaw ? JSON.parse(localRaw) : {};

                const merged: Record<string, string> = {};
                const allKeys = new Set([
                    ...Object.keys(offlineSaved?.answers ?? {}),
                    ...Object.keys(localParsed),
                ]);
                for (const id of allKeys) {
                    if (validIds.has(id)) {
                        merged[id] = localParsed[id] ?? offlineSaved?.answers?.[id];
                    }
                }

                if (!cancelled) {
                    setInitialAnswers(merged);

                    const savedEnd = localStorage.getItem(`quiz-${currentQuizId}-end`);
                    if (savedEnd) {
                        setTimerEnd(Number(savedEnd));
                    } else {
                        const endTime = Date.now() + TIMER_DURATION;
                        setTimerEnd(endTime);
                        localStorage.setItem(`quiz-${currentQuizId}-end`, endTime.toString());
                    }
                }
            }

            if (!cancelled) {
                setLoading(false);
                setHydrated(true);
            }
        };

        loadQuiz();
        return () => { cancelled = true; };
    }, [unit, userId]);

    return {
        questions, setQuestions, quizId, quizCreator,
        loading, hydrated, isPremium, totalQuestions,
        timerEnd, setTimerEnd, questionsSource, initialAnswers,
    };
}