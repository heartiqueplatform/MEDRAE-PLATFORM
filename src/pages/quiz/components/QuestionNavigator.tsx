// src/pages/quiz/components/QuestionNavigator.tsx

"use client";

import { Filter } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
    courseOptions: string[];
    selectedCourse: string;
    onCourseChange: (c: string) => void;
    showMineOnly: boolean;
    onToggleMine: () => void;
    canShowMine: boolean;
    // 🆕 Unanswered-only filter (restored from original monolith)
    showUnansweredOnly: boolean;
    onToggleUnanswered: () => void;
}

export function QuestionNavigator({
    courseOptions, selectedCourse, onCourseChange,
    showMineOnly, onToggleMine, canShowMine,
    showUnansweredOnly, onToggleUnanswered,
}: Props) {
    return (
        <div className="flex items-center gap-2 overflow-x-auto pb-3 mt-1 scrollbar-hide px-3 md:px-0">
            <Filter className="w-4 h-4 text-slate-500 shrink-0" />
            {courseOptions.map((course) => (
                <button
                    key={course}
                    onClick={() => onCourseChange(course)}
                    className={cn(
                        "px-3 py-1.5 rounded-full whitespace-nowrap transition-all text-[12px] font-bold",
                        selectedCourse === course
                            ? "bg-indigo-600 text-white"
                            : "bg-white dark:bg-white/[0.06] text-slate-600 dark:text-slate-300"
                    )}
                    style={{ touchAction: "manipulation" }}
                >
                    {course}
                </button>
            ))}

            {/* 🆕 Unanswered toggle — sits between course chips and Mine */}
            <button
                onClick={onToggleUnanswered}
                className={cn(
                    "px-3 py-1.5 rounded-full whitespace-nowrap transition-all text-[12px] font-bold",
                    showUnansweredOnly
                        ? "bg-amber-500 text-white"
                        : "bg-white dark:bg-white/[0.06] text-amber-700 dark:text-amber-300"
                )}
                style={{ touchAction: "manipulation" }}
            >
                Unanswered
            </button>

            {canShowMine && (
                <button
                    onClick={onToggleMine}
                    className={cn(
                        "px-3 py-1.5 rounded-full whitespace-nowrap transition-all text-[12px] font-bold",
                        showMineOnly
                            ? "bg-emerald-600 text-white"
                            : "bg-white dark:bg-white/[0.06] text-emerald-700 dark:text-emerald-300"
                    )}
                    style={{ touchAction: "manipulation" }}
                >
                    Mine
                </button>
            )}
        </div>
    );
}