// src/pages/last-minute/reader/readerTypes.ts

export type Q = {
    id: string;
    paper_id: string;
    question_order: number;
    question_text: string;
    option_a: string;
    option_b: string;
    option_c: string;
    option_d: string;
    topic: string | null;
    difficulty: string | null;
    audio_url: string | null;
    likes_count: number;
    comments_count: number;
    shares_count: number;
};

export type Reveal = {
    is_correct: boolean;
    correct_answer: string;
    explanation: string;
};

export type EntitlementRow = { expires_at: string; is_active: boolean } | null;

export type Comment = {
    id: string;
    question_id: string;
    paper_id: string;
    user_id: string;
    body: string;
    parent_id: string | null;
    created_at: string;
    author_name: string | null;
    author_avatar: string | null;
};

export type PaperMeta = {
    id: string;
    title: string;
    question_count: number;
    created_by: string | null;
    creator_name: string | null;
    creator_avatar: string | null;
    creator_role: string | null;
};

export type AttemptData = {
    answers_json: Record<string, string>;
    completed_at: string | null;
};

export type CompletedSummary = {
    correct: number;
    total: number;
    pct: number;
};

export const BATCH = 20;
export const REASON_OPTIONS = ["Misread question", "Concept gap", "Rushed", "Guess"];