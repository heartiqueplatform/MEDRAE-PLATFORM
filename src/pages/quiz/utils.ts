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
    // `head: true` → no rows returned (count only).
    // `count: "planned"` → uses Postgres stats (fast). "exact" counts every row
    //                     (accurate but slower on large tables). We don't need
    //                     exact — this is a display total, not a transaction.
    // `select("id")` → we don't return rows anyway; "id" is a small column.
    const { count, error } = await supabase
        .from("quiz_questions")
        .select("id", { count: "planned", head: true })
        .eq("quiz_id", quizId);
    if (error) return 0;
    return count || 0;
}