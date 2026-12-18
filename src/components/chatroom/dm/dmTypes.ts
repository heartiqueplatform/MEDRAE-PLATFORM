// src/components/chatroom/dm/dmTypes.ts
// ─────────────────────────────────────────────────────────────
// Shared types + constants for the DM hooks split.
// All existing types come from ../types — this just adds
// helper shapes used inside the dm/ folder.
// ─────────────────────────────────────────────────────────────
import type { DMThread, DMMessage, DMTimelineItem, DMThreadSummary, PersonalInteraction, InteractionType, InteractionTemplate } from "../types";

export type {
    DMThread, DMMessage, DMTimelineItem, DMThreadSummary,
    PersonalInteraction, InteractionType, InteractionTemplate,
};

export interface QuestionSnapshot {
    question_id: string;
    quiz_id: string;
    unit_code: string | null;
    question_text: string;
    option_a: string;
    option_b: string;
    option_c: string;
    option_d: string;
    correct_answer: "A" | "B" | "C" | "D";
    explanation: string;
    marks: number;
    topic: string | null;
    difficulty: string | null;
}

export interface ChallengeSnapshot {
    title: string;
    questions: Array<{
        id: string;
        question_text: string;
        option_a: string;
        option_b: string;
        option_c: string;
        option_d: string;
        correct_answer: "A" | "B" | "C" | "D";
        explanation: string;
    }>;
}

/** Event detail shape for `open-dm-user` */
export interface OpenDMUserDetail {
    userId: string;
    name: string;
    avatar_url: string | null;
}

export function orderPair(a: string, b: string): [string, string] {
    return a < b ? [a, b] : [b, a];
}

// ── Re-exported as named type aliases for convenience ─────
export type {
    DMThread as DMThreadType,
    DMMessage as DMMessageType,
    DMTimelineItem as DMTimelineItemType,
    DMThreadSummary as DMThreadSummaryType,
    PersonalInteraction as PersonalInteractionType,
    InteractionType as InteractionTypeEnum,
    InteractionTemplate as InteractionTemplateType,
};