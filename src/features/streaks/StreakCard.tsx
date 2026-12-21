// src/features/streaks/StreakCard.tsx
import { Flame, Trophy } from "lucide-react";
import { StreakBadge } from "./StreakBadge";

interface Props {
    current: number;
    best: number;
    onClick?: () => void;
    className?: string;
}

/**
 * Medium card — number + best + gap.
 * For dashboards and side panels.
 */
export function StreakCard({ current, best, onClick, className = "" }: Props) {
    const gap = Math.max(0, best - current);
    const Wrapper: any = onClick ? "button" : "div";
    const wrapperProps = onClick
        ? {
            type: "button",
            onClick,
            style: { touchAction: "manipulation" as const },
        }
        : {};

    return (
        <Wrapper
            {...wrapperProps}
            className={`w-full text-left rounded-2xl
                        bg-white dark:bg-[#161b22]
                        p-4 flex items-center gap-3
                        ${onClick ? "active:scale-[0.99] transition-transform" : ""}
                        ${className}`}
        >
            <div className="h-11 w-11 rounded-xl bg-amber-50 dark:bg-amber-500/10 flex items-center justify-center shrink-0">
                <Flame className="w-5 h-5 text-amber-500" strokeWidth={2.4} />
            </div>
            <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums leading-none">
                        {current}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {current === 1 ? "day" : "days"}
                    </span>
                </div>
                {best > 0 && (
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <Trophy className="w-3 h-3 text-amber-500" />
                        Best {best}
                        {gap > 0 && (
                            <span className="text-slate-400 dark:text-slate-500">
                                · {gap} to restore
                            </span>
                        )}
                    </div>
                )}
            </div>
            <StreakBadge current={current} size="md" />
        </Wrapper>
    );
}