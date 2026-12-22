// src/components/flashcard/types.ts

export interface FlashcardType {
    id: string;
    type: string;
    title?: string;
    text: string;
    related_unit?: string;
    difficulty?: string;
    tags?: string;
    image_url?: string;
    source?: string;
    exam_relevance?: string;
    views_count: number;
    likes_count: number;
    saves_count: number;
    reports_count: number;
    is_active: boolean;
    is_liked?: boolean;
    is_saved?: boolean;
    is_reported?: boolean;
    report_reason?: string | null;
}

export interface CacheEntry {
    data: FlashcardType;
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
    reason?: string;       // for reports
    createdAt: number;
    retries: number;
    lastError?: string;
}

export const FLASHCARD_REPORT_REASONS = [
    "Incorrect or misleading medical information",
    "Outdated clinical guidelines",
    "Spam or promotional content",
    "Copyright violation",
    "Duplicate flashcard",
    "Poor quality or confusing content",
    "Other (please specify)",
];