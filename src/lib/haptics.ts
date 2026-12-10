// src/lib/haptics.ts
// 🍼 Bulletproof haptic feedback helper.
// - No-ops safely on iOS (no vibrate API)
// - Fires even if the click came from a complex event
// - Falls back gracefully if API is missing/throttled

export function haptic(
    pattern: number | number[] = 15,
): boolean {
    try {
        if (typeof window === "undefined") return false;
        if (typeof navigator === "undefined") return false;

        const nav = navigator as Navigator & {
            vibrate?: (p: number | number[]) => boolean;
        };
        if (typeof nav.vibrate !== "function") return false;

        // Some browsers silently reject if called too soon after a previous call.
        // We call it directly — no setTimeout, no awaits before this.
        return nav.vibrate(pattern);
    } catch {
        return false;
    }
}