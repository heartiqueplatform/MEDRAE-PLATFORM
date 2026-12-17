// src/components/chatroom/interactionConfig.ts
// ─────────────────────────────────────────────────────────────
// Single config for all 11 personal interaction types.
//   • source: "template" = uses interaction_templates rows
//             "bank"     = fetches from existing quiz_questions / challenges
//   • externalTable: which external table the "bank" source reads
//   • payloadSchema / responseSchema: documented shapes — code reads them
// ─────────────────────────────────────────────────────────────
import type { InteractionType } from "./types";

export type InteractionMode = "quick" | "personalize" | "create";

export interface InteractionTypeConfig {
    type: InteractionType;
    label: string;
    emoji: string;
    description: string;
    modes: InteractionMode[];
    expectsResponse: boolean;
    /** Where the send payload comes from. */
    source: "template" | "bank";
    /** Which external table the bank source reads (only when source = "bank"). */
    externalTable?: "quiz_questions" | "challenges";
    /** When true, tapping the type tile skips the template picker. */
    skipTemplatePicker?: boolean;
    createFields?: Array<{
        key: string;
        label: string;
        kind: "text" | "date" | "time" | "two_choices";
        placeholder?: string;
    }>;
}

export const INTERACTION_CONFIG: Record<InteractionType, InteractionTypeConfig> = {
    question: {
        type: "question",
        label: "Question",
        emoji: "❓",
        description: "Curiosity — send a real quiz question.",
        modes: ["quick"],
        expectsResponse: true,
        source: "bank",
        externalTable: "quiz_questions",
        skipTemplatePicker: true,
    },
    challenge: {
        type: "challenge",
        label: "Challenge",
        emoji: "⚔️",
        description: "Competition — a 10-question duel.",
        modes: ["quick"],
        expectsResponse: true,
        source: "bank",
        externalTable: "challenges",
        skipTemplatePicker: true,
    },
    appreciate: {
        type: "appreciate",
        label: "Appreciate",
        emoji: "💛",
        description: "Recognition — say thanks.",
        modes: ["quick", "personalize"],
        expectsResponse: false,
        source: "template",
    },
    surprise: {
        type: "surprise",
        label: "Surprise",
        emoji: "🎁",
        description: "Excitement — a fun reveal.",
        modes: ["quick"],
        expectsResponse: false,
        source: "template",
    },
    ask_me: {
        type: "ask_me",
        label: "Ask Me",
        emoji: "💬",
        description: "Discovery — a prompt for them to answer.",
        modes: ["quick", "personalize"],
        expectsResponse: true,
        source: "template",
    },
    make_a_plan: {
        type: "make_a_plan",
        label: "Make a Plan",
        emoji: "📅",
        description: "Togetherness — invite them to something.",
        modes: ["quick", "create"],
        expectsResponse: true,
        source: "template",
        createFields: [
            { key: "date", label: "Date", kind: "date" },
            { key: "time", label: "Time", kind: "time" },
            { key: "location", label: "Location", kind: "text", placeholder: "e.g. Library" },
        ],
    },
    sedate: {
        type: "sedate",
        label: "Sedate",
        emoji: "😄",
        description: "Happiness — nursing humour or a sweet break.",
        modes: ["quick"],
        expectsResponse: false,
        source: "template",
    },
    confess: {
        type: "confess",
        label: "Confess",
        emoji: "🤫",
        description: "Expression — say something unsaid.",
        modes: ["quick", "personalize"],
        expectsResponse: false,
        source: "template",
    },
    remember: {
        type: "remember",
        label: "Remember",
        emoji: "📸",
        description: "Nostalgia — share a memory or throwback.",
        modes: ["quick", "personalize"],
        expectsResponse: false,
        source: "template",
    },
    cheer_up: {
        type: "cheer_up",
        label: "Cheer Up",
        emoji: "🌤️",
        description: "Support — genuine encouragement.",
        modes: ["quick", "personalize"],
        expectsResponse: false,
        source: "template",
    },
    this_or_that: {
        type: "this_or_that",
        label: "This or That",
        emoji: "🔀",
        description: "Playfulness — two choices, both answer.",
        modes: ["quick", "create"],
        expectsResponse: true,
        source: "template",
        createFields: [
            { key: "optionA", label: "Option A", kind: "text", placeholder: "e.g. Night shift" },
            { key: "optionB", label: "Option B", kind: "text", placeholder: "e.g. Day shift" },
        ],
    },
};

/** Ordered list for the launcher grid. */
export const INTERACTION_ORDER: InteractionType[] = [
    "question",
    "challenge",
    "appreciate",
    "surprise",
    "ask_me",
    "make_a_plan",
    "sedate",
    "confess",
    "remember",
    "cheer_up",
    "this_or_that",
];

/** Types eligible for one-tap "Surprise me" (quick send, no config). */
export const SURPRISE_ME_TYPES: InteractionType[] = [
    "appreciate",
    "surprise",
    "sedate",
    "cheer_up",
];

export function buildInteractionPayload(
    type: InteractionType,
    templatePayload: Record<string, unknown>,
    mode: InteractionMode,
    userFields?: Record<string, string>,
    note?: string
): Record<string, unknown> {
    const base: Record<string, unknown> = { ...templatePayload };
    const cfg = INTERACTION_CONFIG[type];

    if (mode === "create" && cfg.createFields && userFields) {
        cfg.createFields.forEach((f) => {
            const v = userFields[f.key];
            if (typeof v === "string" && v.trim()) base[f.key] = v.trim();
        });
    }

    if (mode === "personalize" && typeof note === "string" && note.trim()) {
        base.note = note.trim();
    }

    return base;
}

export function interactionPreview(
    type: InteractionType,
    payload: Record<string, unknown>,
    fallbackTitle = ""
): string {
    const label = INTERACTION_CONFIG[type]?.label || type;
    const note = typeof payload?.note === "string" && payload.note.trim()
        ? ` — ${payload.note.trim()}`
        : "";
    return `${label}${note || (fallbackTitle ? ` — ${fallbackTitle}` : "")}`;
}