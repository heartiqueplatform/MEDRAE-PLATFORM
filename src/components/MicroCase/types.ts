// src/components/MicroCase/types.ts

export interface MicroCaseCardType {
    id: string;
    title?: string;
    scenario: string;
    question: string;
    answer: string;
    explanation?: string;
    related_unit?: string;
    difficulty?: string;
    tags?: string;
    views_count: number;
    likes_count: number;
    saves_count: number;
    reports_count: number;
}

export interface UserStateCache {
    isLiked: boolean;
    isSaved: boolean;
    isReported: boolean;
    reportReason: string | null;
    ts: number;
}

export type MutationKind = "like" | "save" | "report";
export type MutationOp = "add" | "remove";

export interface QueuedMutation {
    id: string;            // `${userId}:${cardId}:${kind}`
    userId: string;
    cardId: string;
    kind: MutationKind;
    op: MutationOp;
    reason?: string;
    createdAt: number;
    retries: number;
    lastError?: string;
}

export const REPORT_REASONS = [
    "Inappropriate or offensive content",
    "Medical misinformation",
    "Spam or promotional",
    "Copyright violation",
    "Duplicates another case",
    "Other (please specify)",
];