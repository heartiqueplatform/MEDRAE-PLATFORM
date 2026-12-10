// src/pages/contribute/types.ts

export type EnrollmentStatus = "pending" | "approved" | "rejected" | "suspended";

export type Step = "mode" | "meta" | "questions" | "review";

export type Mode = "existing" | "new" | "nsc";

export type Curriculum = "BSN" | "KRCHN";

export interface DraftQuestion {
    /** Temporary client id — used only for React keys */
    tempId: string;
    question_text: string;
    option_a: string;
    option_b: string;
    option_c: string;
    option_d: string;
    correct_answer: "A" | "B" | "C" | "D";
    explanation: string;
    additional: string;
    difficulty: "easy" | "medium" | "hard";
    course_tag: string;
}

export interface DraftQuiz {
    title: string;
    description: string;
    course: string;
    unit: string;
    unit_code: string;
    topic: string;
    quiz_type: "mcq" | "short" | "guide";
    is_free: boolean;
    image_url: string;
    accent_color: string;
    questions: DraftQuestion[];
    /** Only used in `new` mode — NSC doesn't link to a curriculum */
    curricula: Curriculum[];
}

/** Row shape returned by the UnitPickerStep query */
export interface UnitOption {
    id: string;
    title: string;
    unit: string | null;
    unit_code: string | null;
    course: string | null;
    accent_color: string | null;
    question_count: number | null;
}