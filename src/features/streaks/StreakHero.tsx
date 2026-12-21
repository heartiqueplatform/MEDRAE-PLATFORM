// src/features/streaks/StreakHero.tsx
import { Flame, Trophy, Sparkles } from "lucide-react";
import { BackChevronButton } from "./BackChevronButton";

interface Props {
    current: number;
    best: number;
    /** Shown in the top pill. Default: "Restore reward" */
    eyebrow?: string;
    /** Optional text under the number. If omitted, prints the default copy */
    caption?: React.ReactNode;
    /** Show the chevron back button inside the card */
    showBack?: boolean;
    onBack?: () => void;
}

/**
 * Big gradient hero — used in StreakRestore and the welcome modal.
 * The back chevron is INSIDE the card, top-left, white icon on gradient.
 */
export function StreakHero({
    current,
    best,
    eyebrow = "Restore reward",
    caption,
    showBack = false,
    onBack,
}: Props) {
    return (
        <div className="relative overflow-hidden rounded-3xl
                        bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500
                        p-6 md:p-8 text-white
                        shadow-lg shadow-amber-500/20 dark:shadow-amber-500/10">
            <div className="absolute -top-16 -right-16 w-48 h-48 bg-white/10 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute -bottom-20 -left-10 w-52 h-52 bg-rose-300/20 rounded-full blur-3xl pointer-events-none" />

            {showBack && (
                <div className="relative z-10 mb-3 -mt-1">
                    <BackChevronButton variant="onDark" onBack={onBack} />
                </div>
            )}

            <div className="relative">
                <div className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider
                                bg-white/20 backdrop-blur px-2.5 py-1 rounded-xl mb-4">
                    <Sparkles size={11} />
                    {eyebrow}
                </div>

                <div className="flex items-end gap-3 mb-2">
                    <Flame className="w-8 h-8 text-yellow-200 drop-shadow" strokeWidth={2.4} />
                    <span className="text-5xl md:text-6xl tracking-tight leading-none tabular-nums">
                        {current}
                    </span>
                    <span className="text-sm font-semibold opacity-80 mb-2">days</span>
                </div>

                <p className="text-sm opacity-95">
                    {caption ?? (
                        <>
                            You were at <strong>{best} days</strong> — one friend away from getting back there.
                        </>
                    )}
                </p>

                {best > 0 && (
                    <div className="mt-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full
                                    bg-white/20 backdrop-blur text-[11px] font-bold">
                        <Trophy size={12} className="text-yellow-200" />
                        Best: {best} days
                    </div>
                )}
            </div>
        </div>
    );
}