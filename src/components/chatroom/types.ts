// src/components/chatroom/types.ts
// Single source of truth for chat types + constants.

export interface Message {
    id: number;
    unit_code: string;
    user_id: string;
    content: string;
    created_at: string;
    sender_name?: string;
    avatar_url?: string | null;
    replyToId?: number | null;
    deleted?: boolean;
    replyToContent?: string;
}

export interface Unit {
    id: string;
    unit_code: string;
    title: string;
    image_url?: string | null;
}

export type ActiveScreen = "list" | "chat";

export type LayoutMode = "stacked" | "columns";

// ── PERSONAL MESSAGING (Phase 3) ────────────────────────────────

/** One of the 11 personal interaction types. Exact names — do not rename. */
export type InteractionType =
    | "question"
    | "challenge"
    | "appreciate"
    | "surprise"
    | "ask_me"
    | "make_a_plan"
    | "sedate"
    | "confess"
    | "remember"
    | "cheer_up"
    | "this_or_that";

export type InteractionStatus =
    | "sent"
    | "delivered"
    | "read"
    | "responded"
    | "dismissed";

/** Ready-made card from interaction_templates. */
export interface InteractionTemplate {
    id: number;
    type: InteractionType;
    title: string;
    body: string;
    image_url: string | null;
    payload: Record<string, unknown>;
    is_active: boolean;
}

/**
 * A personal interaction instance. Rendered inside a DM thread as an
 * interaction card, distinct from plain text messages.
 *
 * `payload` shape per type:
 *   question      → { question_id: number | string }
 *   challenge     → { challenge_id: number | string }
 *   make_a_plan   → { date?: string, time?: string, location?: string }
 *   this_or_that  → { optionA: string, optionB: string }
 *   all others    → {} (optional { note?: string })
 *
 * `response` shape per type (written by recipient):
 *   question      → { answer: string }
 *   challenge     → { accepted: boolean, score?: number }
 *   ask_me        → { answer: string }
 *   make_a_plan   → { accepted: boolean }
 *   this_or_that  → { choice: "A" | "B" }
 *   appreciate / surprise / sedate / confess / remember / cheer_up
 *                 → { seen: true } (or { note?: string })
 */
export interface PersonalInteraction {
    id: number;
    sender_id: string;
    recipient_id: string;
    thread_id: string;
    type: InteractionType;
    template_id: number | null;
    payload: Record<string, unknown>;
    response: Record<string, unknown> | null;
    status: InteractionStatus;
    created_at: string;
    responded_at: string | null;
    read_at: string | null;
}

/** 1:1 conversation container. user_a < user_b always. */
export interface DMThread {
    id: string;
    user_a: string;
    user_b: string;
    last_message_at: string;
    created_at: string;
}

/** 1:1 text message. */
export interface DMMessage {
    id: number;
    thread_id: string;
    sender_id: string;
    content: string;
    reply_to_id: number | null;
    deleted: boolean;
    created_at: string;
    // NEW — edit tracking
    edited_at?: string | null;
    original_content?: string | null;
    // Denormalized render helpers
    /** Denormalized for render — filled from profiles. */
    sender_name?: string;
    avatar_url?: string | null;
    reply_to_content?: string;
}

/**
 * Unified timeline entry for a DM thread — either a text message or an
 * interaction card. The DM panel renders these in created_at order.
 */
export type DMTimelineItem =
    | { kind: "text"; data: DMMessage }
    | { kind: "interaction"; data: PersonalInteraction };

/** Thread row enriched for the Personal list panel. */
export interface DMThreadSummary {
    thread: DMThread;
    other_user_id: string;
    other_user_name: string;
    other_user_avatar: string | null;
    last_message_preview: string;
    last_message_at: string;
    unread_count: number;
}

// ── CACHE ───────────────────────────────────────────────────────

// Cache keys (chatCache module handles memory + localStorage + TTL + dedupe)
export const CK = {
    UNITS: "units",
    ARCHIVED: "archived",
    PINNED: "pinned",
    MESSAGES_PREFIX: "messages_",
    LAST_READ_PREFIX: "last_read_",
    // Personal messaging (Phase 3)
    DM_THREADS_PREFIX: "dm_threads_",        // + userId
    DM_MESSAGES_PREFIX: "dm_msgs_",          // + threadId
    DM_INTERACTIONS_PREFIX: "dm_ints_",      // + threadId
    TEMPLATES: "int_templates",
    SUGGESTED_USERS_PREFIX: "suggested_",    // + userId
} as const;

export const TTL = {
    UNITS: 30 * 60 * 1000,
    STATE: 60 * 1000,
    MESSAGES: 2 * 60 * 1000,
    // Personal messaging (Phase 3)
    DM_THREADS: 60 * 1000,
    DM_MESSAGES: 60 * 1000,
    DM_INTERACTIONS: 2 * 60 * 1000,
    TEMPLATES: 30 * 60 * 1000,
    SUGGESTED_USERS: 10 * 60 * 1000,
} as const;

export const LOCAL_AVATARS = [
    "/background05.jpg",
    "/indexbackground3.jpg",
    "/background03.jpg",
    "/background02.jpg",
    "/background06.jpg",
    "/terms (1).png",
    "/indexbackground2.jpg",
] as const;

export const LONG_PRESS_MS = 500;