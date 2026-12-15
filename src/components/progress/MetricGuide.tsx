// src/components/progress/MetricGuide.tsx

import { memo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { playSound } from "@/lib/soundManager";
import { MINUTES_PER_QUESTION } from "./cache";

const vibrate = (p: number | number[] = 15) => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator)
        navigator.vibrate(p);
};
const tap = () => {
    playSound("ui-tap");
    vibrate(12);
};

function GuideRow({
    chip,
    chipClass,
    label,
    body,
}: {
    chip: string;
    chipClass: string;
    label: string;
    body: string;
}) {
    return (
        <div className="flex items-start gap-2">
            <div
                className={`h-6 w-6 rounded-lg flex items-center justify-center
                       text-[11px] font-bold shrink-0 ${chipClass}`}
            >
                {chip}
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
                <strong className="text-slate-900 dark:text-white">{label}:</strong>{" "}
                {body}
            </p>
        </div>
    );
}

function MetricGuideInner({
    open,
    onToggle,
}: {
    open: boolean;
    onToggle: () => void;
}) {
    return (
        <div className="rounded-2xl bg-white dark:bg-[#161b22] p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Metric guide
                </p>
                <button
                    onClick={() => {
                        tap();
                        onToggle();
                    }}
                    className="text-[10px] font-bold uppercase tracking-wider
                     bg-blue-50 dark:bg-blue-400/10
                     text-blue-700 dark:text-blue-400
                     px-2 py-1 rounded-full
                     active:scale-[0.97] transition-transform"
                    style={{ touchAction: "manipulation" }}
                >
                    {open ? "Close" : "How?"}
                </button>
            </div>

            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                Track your journey through core nursing units. Activity is measured
                across three indicators.
            </p>

            <AnimatePresence>
                {open && (
                    <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                    >
                        <div className="pt-2 mt-1 border-t border-slate-100 dark:border-white/[0.04] space-y-2">
                            <GuideRow
                                chip="%"
                                chipClass="bg-blue-50 dark:bg-blue-400/10 text-blue-700 dark:text-blue-400"
                                label="Progress"
                                body="Highest quiz score achieved per unit."
                            />
                            <GuideRow
                                chip="★"
                                chipClass="bg-amber-50 dark:bg-amber-400/10 text-amber-700 dark:text-amber-400"
                                label="Stars"
                                body="5 stars awarded per unit, scaled by best score."
                            />
                            <GuideRow
                                chip="h"
                                chipClass="bg-violet-50 dark:bg-violet-400/10 text-violet-700 dark:text-violet-400"
                                label="Hours"
                                body={`Estimated at ${MINUTES_PER_QUESTION} min per question answered.`}
                            />
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

export const MetricGuide = memo(MetricGuideInner);