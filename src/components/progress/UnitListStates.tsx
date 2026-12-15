// src/components/progress/UnitListStates.tsx

import { memo } from "react";
import { BookOpen } from "lucide-react";

function UnitListSkeletonInner() {
    return (
        <div className="divide-y divide-slate-100 dark:divide-white/[0.04]">
            {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="flex items-center gap-3 p-3 animate-pulse">
                    <div className="h-16 w-16 rounded-full bg-slate-100 dark:bg-white/[0.06]" />
                    <div className="flex-1 space-y-2">
                        <div className="h-3 w-2/3 rounded bg-slate-100 dark:bg-white/[0.06]" />
                        <div className="h-1 w-full rounded bg-slate-100 dark:bg-white/[0.06]" />
                        <div className="h-2 w-1/2 rounded bg-slate-100 dark:bg-white/[0.06]" />
                    </div>
                </div>
            ))}
        </div>
    );
}

function EmptyUnitsInner() {
    return (
        <div className="p-8 text-center space-y-3">
            <div className="h-12 w-12 rounded-full bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center mx-auto">
                <BookOpen className="h-5 w-5 text-slate-400 dark:text-slate-500" />
            </div>
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                No units tracked yet
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-[260px] mx-auto leading-relaxed">
                Complete a quiz to start tracking your progress here.
            </p>
        </div>
    );
}

export const UnitListSkeleton = memo(UnitListSkeletonInner);
export const EmptyUnits = memo(EmptyUnitsInner);