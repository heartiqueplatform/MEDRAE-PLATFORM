// src/pages/last-minute/reader/components/ReaderHeader.tsx

import { ChevronLeft, Timer, ChevronRight } from "lucide-react";
import { playSound } from "@/lib/soundManager";
import { cn } from "@/lib/utils";
import { UserAvatar } from "@/components/ui/avatar";
import { ReaderQuestionStrip } from "./ReaderQuestionStrip";
import type { Q, Reveal } from "../readerTypes";

interface Props {
    paperTitle: string;
    creatorName: string | null;
    creatorAvatar: string | null;
    creatorRole: string | null;
    creatorUserId: string | null;
    onOpenCreator: () => void;
    onBack: () => void;
    onOpenPast: () => void;
    idx: number;
    total: number;
    answeredCount: number;
    dayLeft: number;
    batch: Q[];
    batchStart: number;
    answers: Record<string, string>;
    reveals: Record<string, Reveal>;
    onSelectIdx: (i: number) => void;
    onFinish: () => void;
    progressPct: number;
    stripRef: React.RefObject<HTMLDivElement>;
}

export function ReaderHeader({
    paperTitle, creatorName, creatorAvatar, creatorRole, creatorUserId,
    onOpenCreator, onBack, onOpenPast,
    idx, total, answeredCount, dayLeft,
    batch, batchStart, answers, reveals,
    onSelectIdx, onFinish, progressPct, stripRef,
}: Props) {
    return (
        <header className="shrink-0 w-full border-b border-border bg-background/95 backdrop-blur-sm z-30">
            <div className="w-full px-3 md:px-5 py-2.5 md:py-3 space-y-2">
                <div className="flex items-start gap-2 min-w-0">
                    <button
                        onClick={onBack}
                        aria-label="Back"
                        className="p-2 -ml-1 rounded-full hover:bg-muted transition-colors shrink-0"
                    >
                        <ChevronLeft className="h-5 w-5" />
                    </button>
                    <div className="min-w-0 flex-1">
                        <h1 className="break-words text-base md:text-lg font-bold tracking-tight truncate">
                            {paperTitle}
                        </h1>
                        <p className="text-[11px] md:text-xs text-muted-foreground mt-0.5 tabular-nums">
                            Question {idx + 1} of {total || "?"} · {answeredCount} answered
                        </p>
                        {creatorName && creatorUserId && (
                            <button
                                type="button"
                                onClick={onOpenCreator}
                                className="flex items-center gap-1.5 mt-1 active:scale-[0.97] transition-transform group"
                                aria-label={`View ${creatorName}'s profile`}
                            >
                                <UserAvatar
                                    src={creatorAvatar}
                                    name={creatorName}
                                    size="xs"
                                    className="!w-4 !h-4 ring-1 ring-border/40 shrink-0"
                                />
                                <span className="text-[10px] md:text-[11px] text-muted-foreground truncate group-active:text-foreground/80 transition-colors">
                                    by <span className="font-semibold text-foreground/80 underline-offset-2 group-hover:underline">{creatorName}</span>
                                    {creatorRole && (
                                        <span className="ml-1 text-[9px] uppercase tracking-wider text-muted-foreground/70">
                                            · {creatorRole}
                                        </span>
                                    )}
                                </span>
                            </button>
                        )}
                    </div>
                    <button
                        onClick={onOpenPast}
                        aria-label="Past results"
                        className="shrink-0 flex items-center justify-center h-8 px-3 rounded-full bg-muted hover:bg-muted/70 text-foreground text-[11px] font-bold uppercase tracking-wide transition-all active:scale-95"
                    >
                        Attempts
                    </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 bg-red-50 dark:bg-red-900/20 px-2.5 py-1.5 rounded-lg shrink-0">
                        <Timer className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                        <span className="text-[11px] font-bold tabular-nums text-red-600 dark:text-red-400">
                            {dayLeft}d left
                        </span>
                    </div>
                    <div className="flex items-center gap-1.5 min-w-0 flex-1 justify-end">
                        <ReaderQuestionStrip
                            total={total}
                            idx={idx}
                            batch={batch}
                            batchStart={batchStart}
                            answers={answers}
                            reveals={reveals}
                            onSelectIdx={onSelectIdx}
                            stripRef={stripRef}
                        />
                        <button
                            onClick={onFinish}
                            className="shrink-0 flex items-center justify-center w-8 h-8 rounded-full bg-primary hover:opacity-90 text-primary-foreground transition-all active:scale-95"
                            aria-label="Finish"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                <div className="h-[2px] bg-muted -mx-3 md:-mx-5 mt-1">
                    <div className="h-full bg-primary transition-all duration-500 ease-out" style={{ width: `${progressPct}%` }} />
                </div>
            </div>
        </header>
    );
}