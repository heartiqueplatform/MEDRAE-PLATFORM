// src/workbench/ui/tokens.ts
// ─────────────────────────────────────────────────────────────
// Shared UI tokens for Workbench. No borders anywhere.
// Every page imports from here so the look stays consistent.
// ─────────────────────────────────────────────────────────────

/** Card surface. Soft shadow, no border. */
export const CARD =
    "rounded-2xl bg-card shadow-[0_1px_2px_rgba(0,0,0,0.04)]";

/** Same but for hero cards (Home greeting, balance, summary). */
export const CARD_HERO =
    "rounded-3xl bg-card shadow-[0_2px_8px_rgba(0,0,0,0.05)]";

/** List row — subtle tint on hover, no divider. */
export const ROW =
    "rounded-xl px-3 py-2.5 transition-colors hover:bg-muted/50 active:bg-muted/70";

/** Row used inside a Card — no extra rounding, just padding. */
export const ROW_FLAT =
    "px-1 py-2.5 transition-colors hover:bg-muted/40 rounded-lg";

/** Primary CTA. */
export const BTN_PRIMARY =
    "h-10 rounded-xl bg-primary text-primary-foreground font-medium " +
    "hover:bg-primary/90 active:scale-[0.98] transition-transform";

/** Secondary / outline look without a real border. */
export const BTN_SOFT =
    "h-10 rounded-xl bg-muted/60 text-foreground font-medium " +
    "hover:bg-muted active:scale-[0.98] transition-transform";

/** Ghost — for icon-only actions. */
export const BTN_GHOST =
    "h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground " +
    "hover:bg-muted/70 hover:text-foreground transition-colors";

/** Destructive ghost — delete icons. */
export const BTN_DANGER =
    "h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground " +
    "hover:bg-rose-500/10 hover:text-rose-500 transition-colors";

/** Section label above a group of rows. */
export const LABEL =
    "text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground/70 px-1 mb-1.5";

/** Heading sizes. */
export const H1 = "text-lg font-semibold tracking-tight";
export const H2 = "text-base font-semibold tracking-tight";
export const H3 = "text-sm font-semibold";

/** Inputs — no border, tinted background, soft focus ring. */
export const INPUT =
    "h-10 rounded-xl bg-muted/50 border-0 " +
    "focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:ring-offset-0";

/** Textarea variant. */
export const TEXTAREA =
    "rounded-xl bg-muted/50 border-0 resize-none " +
    "focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:ring-offset-0";

/** Inline meta text (dates, subtitles). */
export const META = "text-[11px] text-muted-foreground";

/** Empty state container. */
export const EMPTY = "flex flex-col items-center justify-center py-12 text-center";

/** Pill / badge. */
export const PILL =
    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium";