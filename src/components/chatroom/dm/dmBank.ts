// src/components/chatroom/dm/dmBank.ts
// ─────────────────────────────────────────────────────────────
// Question + Challenge fetchers from the existing quiz_questions
// table (via the `get_random_questions` RPC).
// ─────────────────────────────────────────────────────────────
import { useCallback } from "react";
import { supabase } from "@/lib/supabaseClient";
import type { QuestionSnapshot, ChallengeSnapshot } from "./dmTypes";

export function useDMBank() {
    const fetchRandomQuestion = useCallback(async (
        unitCode?: string
    ): Promise<QuestionSnapshot | null> => {
        try {
            const { data: rpcData, error: rpcErr } = await supabase.rpc(
                "get_random_questions",
                { limit_count: 10 }
            );
            if (rpcErr) {
                console.warn("[dm] get_random_questions RPC failed:", rpcErr);
            } else if (Array.isArray(rpcData) && rpcData.length > 0) {
                let pick = rpcData[0] as any;
                if (unitCode) {
                    const ids = rpcData.map((r: any) => r.id).filter(Boolean);
                    if (ids.length > 0) {
                        const { data: unitMatches } = await supabase
                            .from("quiz_questions")
                            .select("id, quiz:quizzes!inner(unit_code)")
                            .in("id", ids)
                            .eq("quiz.unit_code", unitCode)
                            .limit(1);
                        if (unitMatches && unitMatches.length > 0) {
                            const matchId = (unitMatches[0] as any).id;
                            const matched = rpcData.find((r: any) => r.id === matchId);
                            if (matched) pick = matched;
                        }
                    }
                }

                let quizId: string | null = pick.quiz_id ?? null;
                let resolvedUnit: string | null = pick.unit_code ?? null;
                if (!quizId) {
                    const { data: qRow } = await supabase
                        .from("quiz_questions")
                        .select("quiz_id")
                        .eq("id", pick.id)
                        .maybeSingle();
                    quizId = qRow?.quiz_id ?? null;
                }
                if (quizId && !resolvedUnit) {
                    const { data: quizRow } = await supabase
                        .from("quizzes")
                        .select("unit_code")
                        .eq("id", quizId)
                        .maybeSingle();
                    resolvedUnit = quizRow?.unit_code ?? null;
                }

                return {
                    question_id: pick.id,
                    quiz_id: quizId || "",
                    unit_code: resolvedUnit,
                    question_text: pick.question_text,
                    option_a: pick.option_a,
                    option_b: pick.option_b,
                    option_c: pick.option_c,
                    option_d: pick.option_d,
                    correct_answer: pick.correct_answer,
                    explanation: pick.explanation ?? "",
                    marks: pick.marks ?? 1,
                    topic: pick.topic ?? null,
                    difficulty: pick.difficulty ?? null,
                };
            }

            // Fallback: direct query
            let q = supabase
                .from("quiz_questions")
                .select(`
                    id, quiz_id, question_text,
                    option_a, option_b, option_c, option_d,
                    correct_answer, explanation, marks, topic, difficulty
                `, { count: "exact", head: true });
            if (unitCode) q = q.eq("quiz_id", unitCode as any);
            const { count, error: cntErr } = await q;
            if (cntErr) throw cntErr;
            const total = count ?? 0;
            if (total === 0) {
                if (unitCode) return fetchRandomQuestion(undefined);
                return null;
            }
            const offset = Math.floor(Math.random() * total);
            const { data, error } = await supabase
                .from("quiz_questions")
                .select(`
                    id, quiz_id, question_text,
                    option_a, option_b, option_c, option_d,
                    correct_answer, explanation, marks, topic, difficulty
                `)
                .range(offset, offset)
                .limit(1)
                .maybeSingle();
            if (error) throw error;
            if (!data) return null;
            const d: any = data;

            let resolvedUnit: string | null = null;
            if (d.quiz_id) {
                const { data: quizRow } = await supabase
                    .from("quizzes")
                    .select("unit_code")
                    .eq("id", d.quiz_id)
                    .maybeSingle();
                resolvedUnit = quizRow?.unit_code ?? null;
            }

            return {
                question_id: d.id,
                quiz_id: d.quiz_id,
                unit_code: resolvedUnit,
                question_text: d.question_text,
                option_a: d.option_a,
                option_b: d.option_b,
                option_c: d.option_c,
                option_d: d.option_d,
                correct_answer: d.correct_answer,
                explanation: d.explanation,
                marks: d.marks ?? 1,
                topic: d.topic ?? null,
                difficulty: d.difficulty ?? null,
            };
        } catch (err) {
            console.warn("[dm] fetchRandomQuestion failed:", err);
            return null;
        }
    }, []);

    const fetchRandomChallenge = useCallback(async (): Promise<ChallengeSnapshot | null> => {
        try {
            const { data, error } = await supabase.rpc("get_random_questions", {
                limit_count: 10,
            });
            if (error) throw error;
            const rows = (data || []) as Array<any>;
            if (rows.length === 0) return null;
            const questions = rows.slice(0, 10).map((r) => ({
                id: r.id,
                question_text: r.question_text,
                option_a: r.option_a,
                option_b: r.option_b,
                option_c: r.option_c,
                option_d: r.option_d,
                correct_answer: r.correct_answer,
                explanation: r.explanation ?? "",
            }));
            return { title: "Friendly challenge", questions };
        } catch (err) {
            console.warn("[dm] fetchRandomChallenge failed:", err);
            return null;
        }
    }, []);

    return { fetchRandomQuestion, fetchRandomChallenge };
}