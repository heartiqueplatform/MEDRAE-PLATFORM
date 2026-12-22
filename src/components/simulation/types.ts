// src/components/simulation/types.ts
export type SimulationPaper = {
    id: string;
    title: string;
    description?: string | null;
    duration?: number | null;
    is_free?: boolean | null;
    is_done?: boolean;
};

export type SimulationQuestion = {
    id: string;
    question_text: string;
    option_a: string;
    option_b: string;
    option_c: string;
    option_d: string;
    correct_answer: string;
};

export type ProfileRow = {
    name?: string | null;
    email?: string | null;
    institution?: string | null;
    course?: string | null;
    county?: string | null;
    phone?: string | null;
    subscription?: string | null;
    role?: string | null;
};

export type UserRole = "student" | "tutor" | "staff";

export type ReactionKind = "like" | "love" | "fire" | "clap" | "wow";

export type PaperStats = {
    paper_id: string;
    like_count: number;
    comment_count: number;
    rating_avg: number;
    rating_count: number;
    my_reaction_kinds: ReactionKind[];
    my_rating: number | null;
};