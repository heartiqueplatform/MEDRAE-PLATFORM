// src/pages/quiz/types.ts

export interface QuestionCreator {
    user_id: string;
    name: string | null;
    avatar_url: string | null;
    role: string | null;
    is_verified_contributor: boolean | null;
    contributor_tier: string | null;
    nck_license_verified: boolean | null;
}

export interface Question {
    id: string;
    quiz_id: string;
    question_text: string;
    option_a: string;
    option_b: string;
    option_c: string;
    option_d: string;
    correct_answer: string;
    explanation: string;
    additional: string | null;
    course_tag?: string;
    created_by: string | null;
    creator?: QuestionCreator | null;
}

export interface Attempt {
    id: string;
    score: number;
    submitted_at: string;
    answers_json: Record<string, string>;
}

export const TIMER_DURATION = 300_000; // 3 hours
export const QUESTIONS_PER_BATCH = 20;