// src/pages/last-minute/LastMinuteFilters.tsx
//
// Board chips + search input.
// Board chips use UserAvatar (was a dead /pwaa-512x512.png reference).

import { Search, X } from "lucide-react";
import { UserAvatar } from "@/components/ui/Avatar";
import { playSound } from "@/lib/soundManager";
import { BOARDS, type BoardFilter } from "./lastMinuteTypes";

interface Props {
    board: BoardFilter;
    onBoardChange: (b: BoardFilter) => void;
    query: string;
    onQueryChange: (q: string) => void;
    searchPlaceholder: string;
}

const BOARD_RING: Record<BoardFilter, string> = {
    All: "ring-gray-500",
    NCK: "ring-purple-500",
    KRCHN: "ring-blue-500",
    KRN: "ring-amber-500",
};

export function LastMinuteFilters({
    board,
    onBoardChange,
    query,
    onQueryChange,
    searchPlaceholder,
}: Props) {
    return (
        <section className="px-4 sm:px-0 space-y-3">
            {/* Board chips — UserAvatar replaces the dead /pwaa-512x512.png */}
            <div className="flex overflow-x-auto scrollbar-hide gap-3 md:gap-4 pb-1 pt-1
                -mx-0 px-0 sm:flex-wrap sm:justify-center sm:overflow-visible">
                {BOARDS.map((b) => {
                    const isActive = board === b;
                    const ring = BOARD_RING[b];
                    return (
                        <button
                            key={b}
                            onClick={() => {
                                playSound("tap");
                                if (navigator.vibrate) navigator.vibrate(15);
                                onBoardChange(b);
                            }}
                            className="flex-shrink-0 flex flex-col items-center gap-1.5 w-[68px] md:w-[76px]
                                focus:outline-none group"
                            aria-pressed={isActive}
                        >
                            <div
                                className={`relative rounded-full p-[2.5px] transition-all duration-200
                                    ${isActive
                                        ? `bg-foreground ring-2 ring-offset-2 ring-offset-background ${ring}`
                                        : "bg-gray-200 dark:bg-gray-700 group-hover:bg-gray-300 dark:group-hover:bg-gray-600"
                                    }`}
                            >
                                <div className="rounded-full p-[2px] bg-background">
                                    <UserAvatar
                                        src={null}
                                        name={b}
                                        size="md"
                                        className="!w-14 !h-14 md:!w-16 md:!h-16"
                                    />
                                </div>
                                {isActive && (
                                    <span
                                        className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full border-2 border-background ${ring.replace("ring-", "bg-")}`}
                                    />
                                )}
                            </div>
                            <span
                                className={`text-[10px] md:text-[11px] font-semibold leading-tight text-center truncate w-full
                                    ${isActive
                                        ? "text-foreground"
                                        : "text-gray-500 dark:text-gray-400 group-hover:text-gray-700 dark:group-hover:text-gray-200"
                                    }`}
                            >
                                {b}
                            </span>
                        </button>
                    );
                })}
            </div>

            {/* Search */}
            <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                <input
                    value={query}
                    onChange={(e) => onQueryChange(e.target.value)}
                    placeholder={searchPlaceholder}
                    className="w-full h-10 pl-8 pr-8 bg-gray-100 dark:bg-gray-900 border-0 rounded-lg text-[13px] font-medium
                        placeholder:text-muted-foreground/70 outline-none
                        focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-primary/20 transition-all"
                />
                {query && (
                    <button
                        onClick={() => onQueryChange("")}
                        aria-label="Clear"
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded hover:bg-muted transition-colors"
                    >
                        <X className="h-3 w-3 text-muted-foreground" />
                    </button>
                )}
            </div>
        </section>
    );
}