// src/components/workbench/WorkbenchLottie.tsx
// ─────────────────────────────────────────────────────────────
// Background Lottie for the Workbench card. Same reliability
// pattern as NotFoundLottie — respects reduced-motion, pauses
// when the tab is hidden, and never blocks the card's tap.
//
// The animation is rendered inside a pointer-events-none wrapper
// so taps always reach the card underneath.
// ─────────────────────────────────────────────────────────────
"use client";

import { Suspense, useEffect, useState } from "react";
import { Lottie } from "lottie-react";
import productivityAnimation from "@/assets/lottie/productivity.json";

interface WorkbenchLottieProps {
    className?: string;
    loop?: boolean;
    /** 0–1. Defaults to 0.55 for hero, lower for default variant. */
    opacity?: number;
}

export default function WorkbenchLottie({
    className,
    loop = true,
    opacity = 0.55,
}: WorkbenchLottieProps) {
    const [reducedMotion, setReducedMotion] = useState(false);
    const [visible, setVisible] = useState(true);

    // Respect user's motion preference
    useEffect(() => {
        const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
        setReducedMotion(mq.matches);
        const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
        mq.addEventListener?.("change", onChange);
        return () => mq.removeEventListener?.("change", onChange);
    }, []);

    // Pause when tab is hidden — battery + CPU friendly
    useEffect(() => {
        const onVis = () => setVisible(!document.hidden);
        document.addEventListener("visibilitychange", onVis);
        return () => document.removeEventListener("visibilitychange", onVis);
    }, []);

    return (
        <div
            aria-hidden
            className={`pointer-events-none w-full h-full ${className ?? ""}`}
            style={{ opacity }}
        >
            <Suspense fallback={null}>
                <Lottie
                    src={productivityAnimation}
                    loop={loop && !reducedMotion && visible}
                    autoplay={!reducedMotion}
                    style={{ width: "100%", height: "100%" }}
                />
            </Suspense>
        </div>
    );
}