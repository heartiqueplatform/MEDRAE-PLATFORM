// src/pages/last-minute/LastMinuteHeader.tsx

import { ChevronLeft, Coins } from "lucide-react";
import { fmt } from "./lastMinuteTypes";

interface Props {
    title: string;
    tokens: number;
    onBack: () => void;
}

export function LastMinuteHeader({ title, tokens, onBack }: Props) {
    return (
        <header className="flex-shrink-0 w-full flex items-center gap-3 px-3 sm:px-6 py-2.5 sm:py-3
                border-b border-gray-100 dark:border-gray-800
                bg-background/95 backdrop-blur-md supports-[backdrop-filter]:bg-background/80
                z-30 safe-top">
            <button
                onClick={onBack}
                aria-label="Go back"
                className="flex items-center justify-center h-10 w-10 rounded-full
                        bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700
                        active:scale-95 transition-all touch-manipulation shrink-0"
            >
                <ChevronLeft className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-gray-900 dark:text-white truncate flex-1">
                {title}
            </h1>
            <div className="shrink-0 flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-gray-100 dark:bg-gray-800">
                <Coins className="w-3.5 h-3.5 text-amber-500" />
                <span className="text-xs font-bold tabular-nums">{fmt(tokens)}</span>
            </div>
        </header>
    );
}