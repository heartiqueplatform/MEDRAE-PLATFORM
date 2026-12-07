// src/components/holiday/MerryChristmasSplash.tsx
"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { Lottie } from "lottie-react";
import merryChristmas from "./Merry_Christmas.json";
import { isHolidaySeason } from "./HolidayPartyRibbon";

interface MerryChristmasSplashProps {
    /** Width of the centered Lottie. Default: 320 */
    size?: number;
    /** Extra classes on the wrapper. */
    className?: string;
    /** Loop the animation. Default: true */
    loop?: boolean;
}

/**
 * Centered Merry Christmas Lottie splash.
 * Same pattern as `HangingOrnaments.tsx`: import the JSON from the
 * same folder, render via `src=`, respect reduced motion + tab
 * visibility, and bail out outside the holiday season (Dec 1 → Jan 7).
 */
export default function MerryChristmasSplash({
    size = 320,
    className = "",
    loop = true,
}: MerryChristmasSplashProps) {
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
            className={`pointer-events-none flex items-center justify-center ${className}`}
            style={{
                width: `min(72vw, ${size}px)`,
                height: `min(72vw, ${size}px)`,
            }}
            aria-hidden="true"
        >
            <Suspense fallback={null}>
                <Lottie
                    src={merryChristmas}
                    loop={loop && !reducedMotion && visible}
                    autoplay={!reducedMotion}
                    style={{ width: "100%", height: "100%" }}
                />
            </Suspense>
        </div>
    );
}