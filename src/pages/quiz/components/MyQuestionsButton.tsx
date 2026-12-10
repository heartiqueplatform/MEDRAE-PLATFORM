// src/pages/quiz/components/MyQuestionsButton.tsx

"use client";

import { Pencil } from "lucide-react";

interface Props {
    onClick: () => void;
    count: number;
}

export function MyQuestionsButton({ onClick, count }: Props) {
    if (count === 0) return null;
    return (
        <button
            onClick={onClick}
            className="shrink-0 h-8 px-2.5 rounded-full
                       bg-emerald-50 dark:bg-emerald-500/10
                       flex items-center gap-1
                       active:scale-95 transition-transform"
            title={`Jump to my ${count} contributed question${count === 1 ? "" : "s"}`}
        >
            <Pencil size={12} className="text-emerald-700 dark:text-emerald-400" />
            <span className="text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300">
                Mine ({count})
            </span>
        </button>
    );
}