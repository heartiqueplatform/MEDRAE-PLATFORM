export interface TriviaQuestion {
    id: string;
    question_text: string;
    option_a: string;
    option_b: string;
    option_c: string;
    option_d: string;
    correct_answer: "A" | "B" | "C" | "D";
}

export interface TopStudent {
    user_id: string;
    name: string;
    score: number;
    avatar_url?: string | null;
    institution?: string | null;
    completedAt?: string | null;
    timeUsed?: number | null;
}

export interface AttemptSnapshot {
    correct_answers: number;
    total_questions: number;
    time_used: number;
}

export type ReactionType = "like" | "fire" | "clap";

export const CACHE_DURATION = 5 * 60 * 1000;
export const REACTION_DEBOUNCE = 300;