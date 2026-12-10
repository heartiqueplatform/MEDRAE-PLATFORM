// src/pages/contribute/components/StepIndicator.tsx

"use client";

import type { Step } from "../types";

const STEPS: { key: Step; label: string }[] = [
    { key: "mode", label: "Type" },
    { key: "meta", label: "Unit" },
    { key: "questions", label: "Questions" },
    { key: "review", label: "Review" },
];

export function StepIndicator({ current }: { current: Step }) {
    const currentIdx = STEPS.findIndex((s) => s.key === current);

    return (
        <div className="flex items-start gap-2 px-1">
            {STEPS.map((s, i) => {
                const done = i < currentIdx;
                const active = i === currentIdx;

                return (
                    <div key={s.key} className="flex-1 flex flex-col items-center gap-1.5">
                        <div
                            className={`h-1.5 w-full rounded-full transition-colors
                                ${done || active
                                    ? "bg-blue-600"
                                    : "bg-slate-200/80 dark:bg-white/[0.08]"
                                }`}
                        />
                        <span
                            className={`text-[10px] font-semibold transition-colors leading-none
                                ${active
                                    ? "text-blue-600 dark:text-blue-400"
                                    : done
                                        ? "text-slate-600 dark:text-slate-400"
                                        : "text-slate-400 dark:text-slate-500"
                                }`}
                        >
                            {s.label}
                        </span>
                    </div>
                );
            })}
        </div>
    );
}