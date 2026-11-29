// src/lib/referral/overlayTriggers.ts
import type { OverlayVariant } from "./overlayCopy";

export const OVERLAY_TRIGGER_TYPES = [
    "referral_nudge",
    "referral_referrer",
    "referral_referee",
] as const;

export type OverlayTriggerType = (typeof OVERLAY_TRIGGER_TYPES)[number];

export function isOverlayTriggerType(t: string): t is OverlayTriggerType {
    return (OVERLAY_TRIGGER_TYPES as readonly string[]).includes(t);
}

export function pickVariant(
    type: OverlayTriggerType,
    meta: {
        lifetimeReferrals?: number;
        daysSinceLastReferral?: number;
        isFirstTime?: boolean;
    } = {}
): OverlayVariant {
    const { lifetimeReferrals = 0, daysSinceLastReferral = 0, isFirstTime } = meta;

    if (type === "referral_referrer") return "has_potential";
    if (type === "referral_referee") return "first_time";

    if (isFirstTime || lifetimeReferrals === 0) return "first_time";
    if (daysSinceLastReferral >= 7) return "streak_break";
    if (lifetimeReferrals >= 5) return "top_earner";
    return "classmate_nudge";
}

const SHOWN_KEY = (userId: string, variant: string) =>
    `overlay_shown:${userId}:${variant}`;

const SHOWN_TTL_HOURS = 24;

export function markOverlayShown(userId: string, variant: string) {
    try {
        localStorage.setItem(SHOWN_KEY(userId, variant), String(Date.now()));
    } catch {
        /* ignore */
    }
}

export function wasOverlayShownRecently(userId: string, variant: string): boolean {
    try {
        const raw = localStorage.getItem(SHOWN_KEY(userId, variant));
        if (!raw) return false;
        const ts = Number(raw);
        if (!Number.isFinite(ts)) return false;
        return Date.now() - ts < SHOWN_TTL_HOURS * 3600_000;
    } catch {
        return false;
    }
}