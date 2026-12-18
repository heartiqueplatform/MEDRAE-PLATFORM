import { supabase } from "@/lib/supabaseClient";
import type { TriviaQuestion, TopStudent, AttemptSnapshot } from "./types";

export async function fetchDailyQuestions(
    date: string,
    limit = 15
): Promise<TriviaQuestion[]> {
    const { data, error } = await supabase.rpc("get_daily_trivia_questions", {
        p_date: date,
        p_limit: limit,
    });
    if (error || !data) return [];
    return data as TriviaQuestion[];
}

export async function fetchMyAttempt(
    userId: string,
    date: string
): Promise<AttemptSnapshot | null> {
    const { data, error } = await supabase
        .from("daily_trivia_results")
        .select("correct_answers, total_questions, time_used")
        .eq("user_id", userId)
        .eq("attempt_date", date)
        .maybeSingle();
    if (error || !data) return null;
    return {
        correct_answers: data.correct_answers,
        total_questions: data.total_questions,
        time_used: data.time_used ?? 0,
    };
}

export async function saveAttempt(args: {
    userId: string;
    quizId: string;
    date: string;
    correct: number;
    total: number;
    timeUsed: number;
}) {
    return supabase.from("daily_trivia_results").upsert(
        {
            user_id: args.userId,
            quiz_id: args.quizId,
            total_questions: args.total,
            correct_answers: args.correct,
            score: args.correct,
            time_used: args.timeUsed,
            attempt_date: args.date,
        },
        { onConflict: ["user_id", "attempt_date"] }
    );
}

/** Count of students who attempted today. */
export async function fetchTodayAttemptCount(date: string): Promise<number> {
    const { count, error } = await supabase
        .from("daily_trivia_results")
        .select("*", { count: "exact", head: true })
        .eq("attempt_date", date);
    if (error) return 0;
    return count ?? 0;
}

/** Leaderboard top 10 with profiles joined. */
export async function fetchTopStudents(date: string): Promise<TopStudent[]> {
    const { data: results } = await supabase
        .from("daily_trivia_results")
        .select("user_id, score, time_used, created_at")
        .eq("attempt_date", date)
        .order("score", { ascending: false })
        .limit(10);

    if (!results || results.length === 0) return [];

    const ids = results.map((r) => r.user_id);
    const { data: profiles } = await supabase
        .from("profiles")
        .select("user_id, name, avatar_url, institution")
        .in("user_id", ids);

    const profileMap = new Map<string, any>();
    profiles?.forEach((p) => profileMap.set(p.user_id, p));

    return results.map((r) => {
        const profile = profileMap.get(r.user_id);
        return {
            user_id: r.user_id,
            score: r.score,
            name: profile?.name || "Student",
            avatar_url: profile?.avatar_url || null,
            institution: profile?.institution || null,
            completedAt: r.created_at,
            timeUsed: r.time_used,
        };
    });
}

/** Fetch all reactions for today, aggregate counts + mine. */
export async function fetchReactionsForDate(
    date: string,
    selfUserId: string
): Promise<{
    counts: Record<string, { like: number; fire: number; clap: number }>;
    mine: Record<string, string[]>;
}> {
    const { data, error } = await supabase
        .from("trivia_reactions")
        .select("reactor_id, target_user_id, reaction")
        .eq("attempt_date", date);
    if (error || !data) return { counts: {}, mine: {} };

    const counts: Record<string, { like: number; fire: number; clap: number }> = {};
    const mine: Record<string, string[]> = {};

    data.forEach((r: any) => {
        const targetId = r.target_user_id;
        const type = r.reaction as "like" | "fire" | "clap";
        if (!counts[targetId]) counts[targetId] = { like: 0, fire: 0, clap: 0 };
        counts[targetId][type] = (counts[targetId][type] || 0) + 1;

        if (r.reactor_id === selfUserId) {
            if (!mine[targetId]) mine[targetId] = [];
            if (!mine[targetId].includes(type)) mine[targetId].push(type);
        }
    });

    return { counts, mine };
}

export async function toggleReactionDb(args: {
    selfUserId: string;
    targetUserId: string;
    reaction: "like" | "fire" | "clap";
    date: string;
    alreadyReacted: boolean;
}) {
    if (args.alreadyReacted) {
        return supabase
            .from("trivia_reactions")
            .delete()
            .eq("reactor_id", args.selfUserId)
            .eq("target_user_id", args.targetUserId)
            .eq("reaction", args.reaction)
            .eq("attempt_date", args.date);
    }
    return supabase.from("trivia_reactions").upsert(
        {
            reactor_id: args.selfUserId,
            target_user_id: args.targetUserId,
            attempt_date: args.date,
            reaction: args.reaction,
        },
        { onConflict: "reactor_id,target_user_id,attempt_date,reaction" }
    );
}