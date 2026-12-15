// src/pages/last-minute/LastMinuteHero.tsx

import { BookOpen, Unlock } from "lucide-react";

interface Props {
    heading: string;
    subheading: string | null;   // e.g. "from KSh 500"
    body: string;
    papersCount: number;
    entitledCount: number;
    papersCountLabel: (n: number) => string;
    unlockedLabel: (n: number) => string;
    visible: boolean;   // only render when papers are loaded
}

export function LastMinuteHero({
    heading,
    subheading,
    body,
    papersCount,
    entitledCount,
    papersCountLabel,
    unlockedLabel,
    visible,
}: Props) {
    return (
        <section className="px-4 sm:px-0 pt-4 pb-3">
            <h2 className="text-[24px] sm:text-[28px] font-black leading-[1.1] tracking-tight">
                {heading}
                {subheading && (
                    <span className="text-muted-foreground"> {subheading}</span>
                )}
            </h2>
            <p className="mt-1 text-[13px] text-muted-foreground leading-snug">
                {body}
            </p>

            {visible && papersCount > 0 && (
                <div className="mt-2.5 flex items-center gap-3 text-[11px] text-muted-foreground flex-wrap">
                    <span className="inline-flex items-center gap-1">
                        <BookOpen className="h-3 w-3" />
                        {papersCountLabel(papersCount)}
                    </span>
                    {entitledCount > 0 && (
                        <>
                            <span className="h-1 w-1 rounded-full bg-border" />
                            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                                <Unlock className="h-3 w-3" />
                                {unlockedLabel(entitledCount)}
                            </span>
                        </>
                    )}
                </div>
            )}
        </section>
    );
}