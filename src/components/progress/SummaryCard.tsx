// src/components/progress/SummaryCard.tsx

import { memo } from "react";
import { Search } from "lucide-react";
import type { SummaryOrEmpty } from "./types";

function Ring({
    value,
    ringClass,
    trackClass,
}: {
    value: number;
    ringClass: string;
    trackClass: string;
}) {
    const radius = 45;
    const circumference = 2 * Math.PI * radius;
    const safeValue = typeof value === "number" && !isNaN(value) ? value : 0;
    const offset = circumference - (safeValue / 100) * circumference;

    return (
        <svg width="120" height="120" viewBox="0 0 120 120">
            <circle
                className={trackClass}
                fill="transparent"
                strokeWidth="10"
                r={radius}
                cx="60"
                cy="60"
            />
            <circle
                className={ringClass}
                fill="transparent"
                strokeWidth="10"
                r={radius}
                cx="60"
                cy="60"
                strokeDasharray={circumference}
                strokeDashoffset={offset}
                strokeLinecap="round"
                transform="rotate(-90 60 60)"
                style={{ transition: "stroke-dashoffset 1s ease" }}
            />
            <text
                x="60"
                y="66"
                textAnchor="middle"
                fontSize="20"
                fontWeight="700"
                className="fill-slate-900 dark:fill-white"
            >
                {safeValue}%
            </text>
        </svg>
    );
}

function Mini({
    label,
    value,
    tone,
}: {
    label: string;
    value: string | number;
    tone: "emerald" | "rose" | "blue" | "neutral";
}) {
    const tones = {
        emerald: "text-emerald-600 dark:text-emerald-400",
        rose: "text-rose-600 dark:text-rose-400",
        blue: "text-blue-600 dark:text-blue-400",
        neutral: "text-slate-900 dark:text-white",
    } as const;
    return (
        <div className="rounded-xl bg-slate-50 dark:bg-[#0d1117] p-2 text-center">
            <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 leading-none mb-1">
                {label}
            </p>
            <p className={`text-[11px] font-bold tabular-nums ${tones[tone]}`}>
                {value}
            </p>
        </div>
    );
}

function SummaryCardInner({
    tone,
    icon,
    title,
    subtitle,
    summary,
    empty,
    emptyBody,
    getMessage,
}: {
    tone: "blue" | "amber";
    icon: React.ReactNode;
    title: string;
    subtitle: string;
    summary: SummaryOrEmpty;
    empty: string;
    emptyBody: string;
    getMessage: (s: any) => { text: string; warning: boolean };
}) {
    const tones = {
        blue: {
            chip: "bg-blue-50 dark:bg-blue-400/10 text-blue-700 dark:text-blue-400",
            ring: "stroke-blue-600 dark:stroke-blue-400",
            track: "stroke-slate-200 dark:stroke-white/[0.06]",
        },
        amber: {
            chip: "bg-amber-50 dark:bg-amber-400/10 text-amber-700 dark:text-amber-400",
            ring: "stroke-amber-500 dark:stroke-amber-400",
            track: "stroke-slate-200 dark:stroke-white/[0.06]",
        },
    } as const;
    const t = tones[tone];

    const message = getMessage(summary);

    return (
        <section className="rounded-2xl bg-white dark:bg-[#161b22] p-4 space-y-3">
            <div className="flex items-center gap-2">
                <div
                    className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${t.chip}`}
                >
                    {icon}
                </div>
                <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 leading-none mb-1">
                        {subtitle}
                    </p>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight truncate">
                        {title}
                    </h3>
                </div>
            </div>

            {!summary || summary === "empty" ? (
                <div className="py-6 text-center">
                    <div className="h-10 w-10 rounded-full mx-auto mb-2 bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center">
                        <Search className="h-4 w-4 text-slate-400 dark:text-slate-500" />
                    </div>
                    <p className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        {empty}
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-[220px] mx-auto leading-snug">
                        {emptyBody}
                    </p>
                </div>
            ) : (
                <>
                    <div className="flex justify-center">
                        <Ring
                            value={summary.latest}
                            ringClass={t.ring}
                            trackClass={t.track}
                        />
                    </div>

                    <div className="grid grid-cols-4 gap-1.5">
                        <Mini label="Best" value={`${summary.best}%`} tone="emerald" />
                        <Mini label="Worst" value={`${summary.worst}%`} tone="rose" />
                        <Mini label="Avg" value={`${summary.average}%`} tone="blue" />
                        <Mini label="Tries" value={summary.attempts} tone="neutral" />
                    </div>

                    <div
                        className={`rounded-xl p-3 text-[11px] font-medium leading-relaxed
              ${message.warning
                                ? "bg-rose-50 dark:bg-rose-400/10 text-rose-700 dark:text-rose-300"
                                : "bg-slate-50 dark:bg-[#0d1117] text-slate-600 dark:text-slate-400"
                            }`}
                    >
                        {message.text}
                    </div>
                </>
            )}
        </section>
    );
}

export const SummaryCard = memo(SummaryCardInner);