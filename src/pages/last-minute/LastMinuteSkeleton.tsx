// src/pages/last-minute/LastMinuteSkeleton.tsx

import { AlertCircle } from "lucide-react";
import OfflineLottie from "@/components/OfflineLottie";

export function LastMinuteSkeleton() {
    return (
        <div className="grid gap-[8px] sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {[1, 2, 3, 4].map((j) => (
                <div key={j} className="rounded-2xl overflow-hidden bg-white dark:bg-[#161b22]">
                    <div className="h-60 sm:h-64 w-full bg-slate-200 dark:bg-white/[0.06] animate-pulse" />
                    <div className="p-4 space-y-3">
                        <div className="h-5 w-3/4 bg-slate-200 dark:bg-white/[0.06] rounded-lg animate-pulse" />
                        <div className="h-4 w-full bg-slate-200 dark:bg-white/[0.06] rounded-lg animate-pulse" />
                        <div className="h-10 w-full bg-slate-200 dark:bg-white/[0.06] rounded-xl mt-2 animate-pulse" />
                    </div>
                </div>
            ))}
        </div>
    );
}

export function LastMinuteOffline() {
    return (
        <div className="text-center py-12 px-4">
            <div className="w-40 h-40 sm:w-52 sm:h-52 mx-auto">
                <OfflineLottie />
            </div>
            <p className="mt-4 font-semibold text-gray-700 dark:text-gray-300">
                You're offline
            </p>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400 max-w-xs mx-auto">
                Last-Minute papers need a connection to load. Come back when you're online.
            </p>
        </div>
    );
}

export function LastMinuteError({ message }: { message: string }) {
    return (
        <div className="text-center py-12 px-4">
            <AlertCircle className="h-8 w-8 text-rose-500 mx-auto mb-3" />
            <p className="text-sm text-rose-600 dark:text-rose-400">{message}</p>
        </div>
    );
}

export function LastMinuteEmpty({
    noPapersCopy,
    noMatchesCopy,
    hasPapers,
    showClear,
    onClear,
    clearCopy,
}: {
    noPapersCopy: string;
    noMatchesCopy: string;
    hasPapers: boolean;
    showClear: boolean;
    onClear: () => void;
    clearCopy: string;
}) {
    return (
        <div className="text-center py-12 px-4">
            <p className="text-gray-500 dark:text-gray-400">
                {hasPapers ? noMatchesCopy : noPapersCopy}
            </p>
            {hasPapers && showClear && (
                <button
                    onClick={onClear}
                    className="mt-2 text-primary text-sm font-medium hover:underline"
                >
                    {clearCopy}
                </button>
            )}
        </div>
    );
}