// src/pages/quiz/utils.ts

import { supabase } from "@/lib/supabaseClient";

export function isValidId(id: unknown): id is string {
    return (
        typeof id === "string" &&
        id.length > 0 &&
        id !== "undefined" &&
        id !== "null"
    );
}

export async function fetchTotalQuestionCount(quizId: string) {
    if (!isValidId(quizId)) return 0;
    const { count, error } = await supabase
        .from("quiz_questions")
        .select("*", { count: "exact", head: true })
        .eq("quiz_id", quizId);
    if (error) return 0;
    return count || 0;
}