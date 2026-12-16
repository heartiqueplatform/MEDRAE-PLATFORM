import { memo } from "react";
import OfflineLottie from "@/components/OfflineLottie";

export const QuizSkeleton = memo(function QuizSkeleton() {
    return (
        <div
            className="space-y-4 px-2 sm:px-0 animate-pulse"
            role="status"
            aria-busy="true"
            aria-label="Loading quizzes"
        >
            <div className="flex items-end justify-between">
                <div className="h-12 w-48 bg-gray-200 dark:bg-gray-800 rounded-lg" />
                <div className="h-8 w-32 bg-gray-200 dark:bg-gray-800 rounded-full" />
            </div>
            <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {[1, 2, 3, 4].map((j) => (
                    <div key={j} className="rounded-xl overflow-hidden bg-white dark:bg-muted/70 shadow-sm">
                        <div className="h-60 sm:h-64 w-full bg-gray-200 dark:bg-gray-800" />
                        <div className="p-4 space-y-3">
                            <div className="h-5 w-3/4 bg-gray-200 dark:bg-gray-800 rounded-lg" />
                            <div className="h-4 w-full bg-gray-200 dark:bg-gray-800 rounded-lg" />
                            <div className="h-4 w-2/3 bg-gray-200 dark:bg-gray-800 rounded-lg" />
                            <div className="flex gap-2 pt-2">
                                <div className="h-6 w-20 bg-gray-200 dark:bg-gray-800 rounded-full" />
                                <div className="h-6 w-16 bg-gray-200 dark:bg-gray-800 rounded-full" />
                            </div>
                            <div className="h-12 w-full bg-gray-200 dark:bg-gray-800 rounded-2xl mt-2" />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
});

export const QuizOffline = memo(function QuizOffline() {
    return (
        <div className="text-center py-12 px-4" role="status">
            <div className="w-40 h-40 sm:w-52 sm:h-52 mx-auto">
                <OfflineLottie />
            </div>
            <p className="mt-4 font-semibold text-gray-700 dark:text-gray-300">You're offline</p>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400 max-w-xs mx-auto">
                Quizzes need a connection to load the first time. Come back when you're online.
            </p>
        </div>
    );
});