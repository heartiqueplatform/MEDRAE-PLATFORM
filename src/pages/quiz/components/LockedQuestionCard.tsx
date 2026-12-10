// src/pages/quiz/components/LockedQuestionCard.tsx

"use client";

import { Sparkles, ChevronRight } from "lucide-react";

interface Props {
    totalQuestions: number;
    batchLimit: number;
    onUpgrade: () => void;
}

export function LockedQuestionCard({ totalQuestions, batchLimit, onUpgrade }: Props) {
    return (
        <div className="flex flex-col items-center justify-center p-8 sm:p-16
                        bg-white dark:bg-[#161b22] rounded-none md:rounded-2xl text-center">
            <div className="w-20 h-20 bg-amber-100 dark:bg-amber-900/30 rounded-xl flex items-center justify-center mb-6">
                <Sparkles className="w-10 h-10 text-amber-600 dark:text-amber-400 animate-pulse" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
                Unit Limit Reached
            </h2>
            <p className="text-gray-600 dark:text-gray-400 mb-8 max-w-sm">
                You've mastered the first {batchLimit} questions! To access the remaining{" "}
                <b>{Math.max(0, totalQuestions - batchLimit)} questions</b> in this unit and
                unlock full clinical rationales, upgrade to a Pro plan.
            </p>
            <button
                onClick={onUpgrade}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-4 px-10 rounded-xl
                           transition-all shadow-lg active:scale-95 flex items-center gap-2 group"
            >
                <span>Access Full Unit Content</span>
                <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </button>
        </div>
    );
}