// src/components/QuizPage/LeavingLottie.tsx
"use client";

import { Suspense, useEffect, useState } from "react";
import { Lottie } from "lottie-react";
import leavingAnimation from "@/assets/lottie/Cat_feeling_loved.json";
import { Loader2 } from "lucide-react";

interface LeavingLottieProps {
    /** Rendered box size in px (square). Default 96. */
    size?: number;
    /** Show the text "Taking you back…" under the animation. Default true. */
    showLabel?: boolean;
}

/**
 * Lottie wrapper for the "leaving quiz" overlay.
 * - Lazy-safe: wrapped in <Suspense> so a slow JSON parse never blocks the modal.
 * - Reduced-motion: renders the static spinner instead of the animation.
 */
export function LeavingLottie({ size = 96, showLabel = true }: LeavingLottieProps) {
    const [reducedMotion, setReducedMotion] = useState(() => {
        if (typeof window === "undefined") return false;
        return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    });

    useEffect(() => {
        const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
        const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
        mq.addEventListener?.("change", onChange);
        return () => mq.removeEventListener?.("change", onChange);
    }, []);

    return (
        <div className="flex flex-col items-center justify-center gap-3" aria-live="polite" aria-busy="true">
            <div
                className="flex items-center justify-center"
                style={{ width: size, height: size }}
            >
                {reducedMotion ? (
                    <Loader2 className="h-7 w-7 text-blue-600 dark:text-blue-400 animate-spin" />
                ) : (
                    <Suspense
                        fallback={
                            <Loader2 className="h-7 w-7 text-blue-600 dark:text-blue-400 animate-spin" />
                        }
                    >
                        <Lottie
                            src={leavingAnimation}
                            loop
                            autoplay
                            rendererSettings={{ preserveAspectRatio: "xMidYMid meet" }}
                            style={{ width: "100%", height: "100%" }}
                        />
                    </Suspense>
                )}
            </div>

            {showLabel && (
                <>
                    <p className="text-[12px] font-bold text-slate-700 dark:text-slate-200">
                        Taking you back…
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        Your progress is saved
                    </p>
                </>
            )}
        </div>
    );
}