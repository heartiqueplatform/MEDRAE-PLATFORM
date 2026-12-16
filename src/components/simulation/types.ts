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