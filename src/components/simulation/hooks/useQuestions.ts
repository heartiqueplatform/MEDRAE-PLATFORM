// src/components/simulation/hooks/useQuestions.ts
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { answersKey, timerKey } from "../constants";
import type { SimulationPaper, SimulationQuestion } from "../types";

function shuffle<T>(arr: T[]): T[] {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

export function useQuestions(paper: SimulationPaper | null) {
    const [questions, setQuestions] = useState<SimulationQuestion[]>([]);
    const [answers, setAnswers] = useState<Record<string, string>>({});
    const [loading, setLoading] = useState(false);
    const [totalDuration, setTotalDuration] = useState(0);
    const aliveRef = useRef(true);

    useEffect(() => {
        aliveRef.current = true;
        return () => {
            aliveRef.current = false;
        };
    }, []);

    useEffect(() => {
        if (!paper) {
            setQuestions([]);
            setAnswers({});
            setTotalDuration(0);
            setLoading(false);
            return;
        }

        const load = async () => {
            setLoading(true);
            try {
                const { data, error } = await supabase
                    .from("simulation_questions")
                    .select(
                        "id, question_text, option_a, option_b, option_c, option_d, correct_answer"
                    )
                    .eq("paper_id", paper.id);
                if (error) throw error;

                const shuffled = data ? shuffle(data as SimulationQuestion[]) : [];

                let saved: Record<string, string> = {};
                try {
                    saved = JSON.parse(localStorage.getItem(answersKey(paper.id)) || "{}");
                } catch {
                    saved = {};
                }

                const unanswered = shuffled.filter((q) => !saved[q.id]);
                if (!aliveRef.current) return;
                setQuestions(unanswered);
                setAnswers(saved);
                setTotalDuration((paper.duration || 60) * 60);
            } catch (err) {
                console.error("[useQuestions] failed:", err);
                if (aliveRef.current) {
                    setQuestions([]);
                    setAnswers({});
                }
            } finally {
                if (aliveRef.current) setLoading(false);
            }
        };

        load();
    }, [paper]);

    const setAnswer = (questionId: string, option: string) => {
        setAnswers((prev) => {
            const next = { ...prev, [questionId]: option };
            if (paper) {
                try {
                    localStorage.setItem(answersKey(paper.id), JSON.stringify(next));
                } catch {
                    /* ignore */
                }
            }
            return next;
        });
    };

    const clearAnswers = () => {
        if (paper) {
            try {
                localStorage.removeItem(answersKey(paper.id));
                localStorage.removeItem(timerKey(paper.id));
            } catch {
                /* ignore */
            }
        }
        setAnswers({});
    };

    return { questions, answers, loading, totalDuration, setAnswer, clearAnswers };
}