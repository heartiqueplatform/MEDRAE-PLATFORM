// src/pages/last-minute/reader/components/ReaderQuestionStrip.tsx

import { cn } from "@/lib/utils";
import type { Q, Reveal } from "../readerTypes";

interface Props {
    total: number;
    idx: number;
    batch: Q[];
    batchStart: number;
    answers: Record<string, string>;
    reveals: Record<string, Reveal>;
    onSelectIdx: (i: number) => void;
    stripRef: React.RefObject<HTMLDivElement>;
}

export function ReaderQuestionStrip({
    total, idx, batch, batchStart, answers, reveals,
    onSelectIdx, stripRef,
}: Props) {
    return (
        <div
            ref={stripRef}
            className="flex items-center gap-1.5 min-w-0 flex-1 justify-start h-11 overflow-x-auto scrollbar-hide scroll-smooth select-none"
        >
            {Array.from({ length: total || 0 }).map((_, i) => {
                const batchQ = batch[i - batchStart];
                const isAnswered = batchQ ? !!answers[batchQ.id] : false;
                const isCurrent = i === idx;
                const isCorrect = batchQ ? reveals[batchQ.id]?.is_correct : false;
                const isWrong = batchQ ? !!reveals[batchQ.id] && !reveals[batchQ.id].is_correct : false;
                return (
                    <button
                        key={i}
                        data-idx={i}
                        onClick={() => onSelectIdx(i)}
                        className={cn(
                            "shrink-0 flex items-center justify-center rounded-full transition-all duration-300 tabular-nums text-[10px] font-bold",
                            isCurrent
                                ? "w-8 h-8 bg-primary text-primary-foreground ring-2 ring-primary ring-offset-2 ring-offset-background"
                                : "w-6 h-6",
                            !isCurrent && isWrong
                                ? "bg-rose-500/20 text-rose-700 dark:text-rose-300"
                                : !isCurrent && (isCorrect || isAnswered)
                                    ? "bg-emerald-500 text-white"
                                    : !isCurrent
                                        ? "bg-muted text-muted-foreground hover:bg-muted/70"
                                        : ""
                        )}
                    >
                        {i + 1}
                    </button>
                );
            })}
        </div>
    );
}