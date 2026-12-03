// src/components/holiday/HangingOrnaments.tsx
"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { Lottie } from "lottie-react";
import christmasOrnaments from "@/assets/lottie/Christmas_Ornaments.json";
import { isHolidaySeason } from "./HolidayPartyRibbon";

interface HangingOrnamentsProps {
    /** Width of the ornament strip. Default: 96px */
    width?: number;
    /** Height of the ornament strip (how far it hangs down). Default: 80px */
    height?: number;
    /** Extra classes on the wrapper. */
    className?: string;
    /** Horizontal offset from the anchor point. Default: -50% */
    offsetX?: string;
    /** Loop the animation. Default: true */
    loop?: boolean;
}

/**
 * Christmas ornaments that hang from a parent element (e.g. the
 * profile avatar). Only renders inside the holiday window
 * (Dec 1 → Jan 7). Outside the window it returns null and the
 * Lottie JSON is never fetched.
 *
 * Position:
 *   - The wrapper is `absolute` with `top-full` (below the parent)
 *     and `left-1/2 -translate-x-1/2` (centered under the parent).
 *   - Everything is `pointer-events-none`, so it never blocks clicks
 *     on the avatar or anything around it.
 */
export default function HangingOrnaments({
    width = 96,
    height = 80,
    className = "",
    offsetX = "-50%",
    loop = true,
}: HangingOrnamentsProps) {
    const inSeason = useMemo(() => isHolidaySeason(), []);
    const [reducedMotion, setReducedMotion] = useState(false);
    const [visible, setVisible] = useState(true);

    useEffect(() => {
        const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
        setReducedMotion(mq.matches);
        const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
        mq.addEventListener?.("change", onChange);
        return () => mq.removeEventListener?.("change", onChange);
    }, []);

    useEffect(() => {
        const onVis = () => setVisible(!document.hidden);
        document.addEventListener("visibilitychange", onVis);
        return () => document.removeEventListener("visibilitychange", onVis);
    }, []);

    if (!inSeason) return null;

    return (
        <div
            className={`pointer-events-none absolute z-30 ${className}`}
            style={{
                top: "100%",          // start exactly below the parent
                left: "50%",
                transform: `translateX(${offsetX})`,
                width,
                height,
                // Negative top-margin pulls the string slightly up so it
                // visually "attaches" to the avatar — no gap.
                marginTop: -4,
            }}
            aria-hidden="true"
        >
            <Suspense fallback={null}>
                <Lottie
                    src={christmasOrnaments}
                    loop={loop && !reducedMotion && visible}
                    autoplay={!reducedMotion}
                    style={{ width: "100%", height: "100%" }}
                />
            </Suspense>
        </div>
    );
}