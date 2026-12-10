// src/pages/quiz/components/RefreshHintCard.tsx

"use client";

import { useEffect, useState } from "react";

interface Props {
    /** How long the hint stays visible on first mount (ms). Default 10s. */
    autoHideAfter?: number;
}

/**
 * 🩹 Amber "refresh if taps don't respond" card.
 * - Shows on mount (first open of a quiz)
 * - Auto-hides after `autoHideAfter` ms (default 10s)
 * - Stays hidden for the rest of this quiz session
 * - Reappears when the quiz page remounts (close/reopen, unit change, refresh)
 *
 * Self-contained: no parent state, no parent effects — drop it in with:
 *   <RefreshHintCard />
 */
export function RefreshHintCard({ autoHideAfter = 10_000 }: Props) {
    const [visible, setVisible] = useState(true);

    useEffect(() => {
        if (!visible) return;
        const t = setTimeout(() => setVisible(false), autoHideAfter);
        return () => clearTimeout(t);
    }, [visible, autoHideAfter]);

    if (!visible) return null;

    return (
        <div
            className="mx-3 md:mx-0 mb-2 rounded-xl bg-amber-50 dark:bg-amber-400/10
                       px-2.5 py-2 flex items-center gap-2"
        >
            <div className="min-w-0 flex-1">
                <p className="text-[10.5px] font-semibold text-amber-900 dark:text-amber-200 leading-snug">
                    Hey! If answers do not respond to taps, please refresh this quiz.
                </p>
                <p className="text-[9.5px] text-amber-700/80 dark:text-amber-300/70 leading-snug mt-0.5">
                    Your progress is saved refreshing will not erase your answers.
                </p>
            </div>
            <button
                onClick={() => window.location.reload()}
                className="shrink-0 h-7 px-3 rounded-xl bg-amber-600 hover:bg-amber-700
                           text-white text-[10.5px] font-bold
                           active:scale-95 transition-transform"
                style={{ touchAction: "manipulation" }}
            >
                Refresh
            </button>
        </div>
    );
}