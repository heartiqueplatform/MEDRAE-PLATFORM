// src/components/assessment-notes/SkeletonCard.tsx
import React from "react";

export const SkeletonCard = React.memo(function SkeletonCard() {
    return (
        <div className="animate-pulse bg-white dark:bg-gray-800 border-0 sm:rounded-xl p-3 md:p-4">
            <div className="space-y-3">
                <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                        <div className="w-8 h-8 bg-gray-200 dark:bg-gray-700 rounded-lg" />
                        <div className="w-32 h-4 bg-gray-200 dark:bg-gray-700 rounded" />
                    </div>
                    <div className="w-12 h-4 bg-gray-200 dark:bg-gray-700 rounded" />
                </div>
                <div className="space-y-2">
                    <div className="w-3/4 h-4 bg-gray-200 dark:bg-gray-700 rounded" />
                    <div className="w-1/2 h-4 bg-gray-200 dark:bg-gray-700 rounded" />
                </div>
                <div className="flex flex-wrap gap-1">
                    <div className="w-16 h-3 bg-gray-200 dark:bg-gray-700 rounded" />
                    <div className="w-20 h-3 bg-gray-200 dark:bg-gray-700 rounded" />
                    <div className="w-14 h-3 bg-gray-200 dark:bg-gray-700 rounded" />
                </div>
                <div className="flex justify-between items-center pt-2 border-0">
                    <div className="flex gap-2">
                        <div className="w-14 h-7 bg-gray-200 dark:bg-gray-700 rounded" />
                        <div className="w-14 h-7 bg-gray-200 dark:bg-gray-700 rounded" />
                    </div>
                    <div className="w-16 h-7 bg-gray-200 dark:bg-gray-700 rounded" />
                </div>
            </div>
        </div>
    );
});