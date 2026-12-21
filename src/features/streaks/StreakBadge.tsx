// src/features/streaks/StreakBadge.tsx
import { Flame } from "lucide-react";

interface Props {
    current: number;
    size?: "sm" | "md";
    className?: string;
}

/**
 * Tiny inline pill: 🔥 15
 * For headers, dashboard rows, anywhere compact.
 */
export function StreakBadge({ current, size = "sm", className = "" }: Props) {
    const dims =
        size === "md"
            ? "h-7 px-2.5 text-[12px] gap-1"
            : "h-6 px-2 text-[11px] gap-0.5";
    return (
        <span
            className={`inline-flex items-center rounded-full font-bold
                        bg-amber-50 dark:bg-amber-500/10
                        text-amber-700 dark:text-amber-300
                        tabular-nums ${dims} ${className}`}
        >
            <Flame className={size === "md" ? "w-3.5 h-3.5" : "w-3 h-3"} />
            {current}
        </span>
    );
}