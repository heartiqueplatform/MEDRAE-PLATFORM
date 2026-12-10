// src/pages/contribute/unitCodeOptions.ts

/**
 * The only unit-code prefixes Medrae recognises.
 * Anything else lands in Paper 1 by accident (see getPaperFromUnitCode
 * in hooks/useUnits.ts). Users may only extend an existing prefix, never
 * invent a new one.
 */
export interface UnitCodePrefix {
    prefix: string;
    label: string;
    paper: string;
    paperNumber: number;
    exampleSuffix: string;
    hint: string;
}

export const UNIT_CODE_PREFIXES: UnitCodePrefix[] = [
    {
        prefix: "HNX1-",
        label: "Paper 1 · Foundational Nursing",
        paper: "Paper 1",
        paperNumber: 1,
        exampleSuffix: "014",
        hint: "HNX1-001 through HNX1-013 are taken. Start at HNX1-014.",
    },
    {
        prefix: "HNX2-",
        label: "Paper 2 · Leadership, Research & Community Health",
        paper: "Paper 2",
        paperNumber: 2,
        exampleSuffix: "017",
        hint: "Existing codes include HNX2-016. Continue the sequence.",
    },
    {
        prefix: "HNX3-",
        label: "Paper 3 · NCLEX Mastery",
        paper: "Paper 3: NCLEX Mastery",
        paperNumber: 99,
        exampleSuffix: "001",
        hint: "Prefix reserved for NCLEX-prep units.",
    },
    {
        prefix: "MD",
        label: "Medical-Surgical (MD Series)",
        paper: "Paper 1A: Medical-Surgical Nursing",
        paperNumber: 5,
        exampleSuffix: "51",
        hint: "MD01 – MD50 exist. Continue with MD51, MD52, …",
    },
    {
        prefix: "FP",
        label: "Practice Paper",
        paper: "Practice Papers",
        paperNumber: 4,
        exampleSuffix: "01",
        hint: "Practice / mock-exam paper codes.",
    },
    {
        prefix: "FUN",
        label: "Fun / Riddles",
        paper: "Take a Break: Nursing Riddles",
        paperNumber: 1.5,
        exampleSuffix: "02",
        hint: "Low-stakes riddles and brain teasers.",
    },
];

/** Splits an existing code into prefix + suffix. Returns null if unrecognised. */
export function splitUnitCode(
    code: string
): { prefix: string; suffix: string } | null {
    const trimmed = code.trim().toUpperCase();
    for (const p of UNIT_CODE_PREFIXES) {
        // For "MD" we want "MD51" → prefix "MD" + suffix "51"
        // For "HNX1-" we want "HNX1-014" → prefix "HNX1-" + suffix "014"
        if (trimmed.startsWith(p.prefix)) {
            return { prefix: p.prefix, suffix: trimmed.slice(p.prefix.length) };
        }
    }
    return null;
}

/** Builds a full code from prefix + suffix, uppercased and trimmed. */
export function joinUnitCode(prefix: string, suffix: string): string {
    return `${prefix}${suffix.trim().toUpperCase()}`;
}