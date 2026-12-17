// src/components/chatroom/list/Sections.tsx
// Small shared pieces: section headers, skeletons, empty states.
import { Users } from "lucide-react";

export function SubSectionHeader({
    icon, label, count,
}: { icon: React.ReactNode; label: string; count: number }) {
    return (
        <div className="px-2.5 pt-3 pb-1 flex items-center gap-1.5">
            <span className="text-gray-400 dark:text-gray-500">{icon}</span>
            <p className="text-[10px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">
                {label}
            </p>
            <span className="text-[9.5px] font-medium text-gray-300 dark:text-gray-600 ml-auto">
                {count}
            </span>
        </div>
    );
}

export function BuddyListSkeleton() {
    return (
        <div className="space-y-1 px-2.5 pt-3">
            {Array.from({ length: 12 }).map((_, i) => (
                <div
                    key={i}
                    className="flex items-center gap-3 py-2 animate-pulse"
                    style={{
                        animationDelay: `${(i % 8) * 60}ms`,
                        opacity: Math.max(0.25, 1 - i * 0.07),
                    }}
                >
                    <div className="h-12 w-12 rounded-full bg-gray-100 dark:bg-[#21262d] shrink-0" />
                    <div className="flex-1 space-y-1.5">
                        <div className="h-3 w-1/3 rounded bg-gray-100 dark:bg-[#21262d]" />
                        <div className="h-2.5 w-2/3 rounded bg-gray-100 dark:bg-[#21262d]" />
                    </div>
                </div>
            ))}
        </div>
    );
}

export function EmptyBuddies({
    isSearching, query,
}: { isSearching: boolean; query: string }) {
    return (
        <div className="px-2.5 py-10 text-center flex flex-col items-center">
            <Users size={28} className="mb-2 text-gray-300 dark:text-gray-600" />
            <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                {isSearching ? `No buddies match "${query}"` : "No buddies yet"}
            </p>
            {!isSearching && (
                <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-1">
                    Tap "Find people" below to search
                </p>
            )}
        </div>
    );
}

export function EmptyUnits({
    isSearching, query,
}: { isSearching: boolean; query: string }) {
    return (
        <div className="py-10 text-center flex flex-col items-center">
            <Users size={28} className="mb-2 text-gray-300 dark:text-gray-600" />
            <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                {isSearching ? `No units match "${query}"` : "No units available"}
            </p>
        </div>
    );
}