// src/components/progress/StatsGrid.tsx

import { memo } from "react";
import type { OverallStats } from "./types";

function StatsGridInner({
    triage,
    stats,
}: {
    triage: any;
    stats: OverallStats;
}) {
    return (
        <div className="grid grid-cols-2 gap-2">
            <div className={`rounded-2xl p-3 ${triage.bgColor}`}>
                <p
                    className={`text-[10px] font-bold uppercase tracking-wider ${triage.textColor}`}
                >
                    Triage
                </p>
                <p
                    className={`text-2xl font-bold leading-none mt-1 tabular-nums ${triage.textColor}`}
                >
                    {triage.code}
                </p>
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-1 truncate">
                    {triage.label}
                </p>
            </div>

            <div className="rounded-2xl p-3 bg-blue-50 dark:bg-blue-400/10">
                <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                    Progress
                </p>
                <p className="text-2xl font-bold leading-none mt-1 tabular-nums text-slate-900 dark:text-white">
                    {Math.round(stats.totalProgress)}
                    <span className="text-sm font-bold text-slate-400 dark:text-slate-500">
                        %
                    </span>
                </p>
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                    Overall mastery
                </p>
            </div>

            <div className="rounded-2xl p-3 bg-violet-50 dark:bg-violet-400/10">
                <p className="text-[10px] font-bold uppercase tracking-wider text-violet-700 dark:text-violet-400">
                    Hours
                </p>
                <p className="text-2xl font-bold leading-none mt-1 tabular-nums text-slate-900 dark:text-white">
                    {stats.totalHours.toFixed(1)}
                    <span className="text-sm font-bold text-slate-400 dark:text-slate-500">
                        h
                    </span>
                </p>
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                    Time invested
                </p>
            </div>

            <div className="rounded-2xl p-3 bg-amber-50 dark:bg-amber-400/10">
                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    Stars
                </p>
                <p className="text-2xl font-bold leading-none mt-1 tabular-nums text-slate-900 dark:text-white">
                    {stats.totalStars}
                </p>
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                    Units earned
                </p>
            </div>
        </div>
    );
}

export const StatsGrid = memo(StatsGridInner);