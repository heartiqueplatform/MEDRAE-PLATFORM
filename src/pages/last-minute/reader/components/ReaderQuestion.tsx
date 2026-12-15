// src/pages/last-minute/reader/components/ReaderQuestion.tsx

import { BookOpen, CheckCircle2, ChevronLeft, ChevronRight, CircleDot, GraduationCap, Sparkles, X, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { playSound } from "@/lib/soundManager";
import type { Q, Reveal } from "../readerTypes";

interface Props {
    idx: number;
    total: number;
    current: Q;
    answered: string | undefined;
    reveal: Reveal | undefined;
    submitting: boolean;
    isMuted: boolean;
    loadingBatch: boolean;
    hasCompletedResult: boolean;
    onSubmit: (letter: "A" | "B" | "C" | "D") => void;
    onPrev: () => void;
    onNext: () => void;
    onFinish: () => void;
    onOpenReview: () => void;
}

export function ReaderQuestion({
    idx, total, current, answered, reveal, submitting, isMuted,
    loadingBatch, hasCompletedResult,
    onSubmit, onPrev, onNext, onFinish, onOpenReview,
}: Props) {
    return (
        <div className="flex flex-col px-2 py-3 md:py-4 rounded-xl bg-white dark:bg-muted/40 text-slate-900 dark:text-slate-100">
            {loadingBatch && (
                <div className="mb-2 flex items-center justify-center gap-2 text-[11px] text-muted-foreground">
                    <Loader2 className="h-3 w-3 animate-spin" /> Loading next batch…
                </div>
            )}
            <div className="flex items-center gap-2 mb-2 text-[10px] md:text-[11px] font-bold uppercase tracking-wider flex-wrap">
                <span className="text-primary">Q{idx + 1}</span>
                {current.topic && (<><span className="h-1 w-1 rounded-full bg-border" /><span className="text-muted-foreground">{current.topic}</span></>)}
                {current.difficulty && (<><span className="h-1 w-1 rounded-full bg-border" /><span className="text-muted-foreground">{current.difficulty}</span></>)}
            </div>

            <p className="font-bold leading-relaxed text-sm md:text-base mb-3 md:mb-4">
                {current.question_text}
            </p>

            {current.audio_url && (
                <div className="mb-4 rounded-lg bg-muted/60 px-3 py-2 flex items-center gap-2">
                    <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="text-[11px] text-muted-foreground">Audio available</span>
                </div>
            )}

            <div className="space-y-1.5 md:space-y-2 text-sm">
                {(["A", "B", "C", "D"] as const).map((letter) => {
                    const text = current[`option_${letter.toLowerCase() as "a" | "b" | "c" | "d"}`];
                    return (
                        <button
                            key={letter}
                            onClick={() => {
                                if (answered) return;
                                if (!isMuted) playSound("tap");
                                onSubmit(letter);
                            }}
                            disabled={!!answered}
                            className={cn(
                                "w-full text-left px-0 md:px-4 py-2.5 md:py-3 rounded-none md:rounded-md font-semibold transition-all duration-150",
                                answered ? "cursor-default opacity-95" : "cursor-pointer"
                            )}
                        >
                            <div
                                className={cn(
                                    "flex justify-between items-center gap-2 min-h-[48px] md:min-h-[52px] py-2 px-3 md:px-4 rounded-lg transition-all duration-200",
                                    !answered ? "bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700/60" : "bg-white dark:bg-slate-800",
                                    answered && reveal && reveal.correct_answer !== letter && answered !== letter ? "opacity-50" : "opacity-100"
                                )}
                            >
                                <div className="flex items-center gap-2 md:gap-3">
                                    <span
                                        className={cn(
                                            "text-xs font-bold w-5 h-5 md:w-6 md:h-6 flex items-center justify-center rounded-md transition-colors duration-300",
                                            answered && reveal && reveal.correct_answer === letter
                                                ? "bg-emerald-500 text-white"
                                                : answered === letter && reveal && reveal.correct_answer !== letter
                                                    ? "bg-rose-500 text-white"
                                                    : "bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400"
                                        )}
                                    >
                                        {letter}
                                    </span>
                                    <span className="text-xs md:text-sm font-medium text-slate-700 dark:text-slate-200">{text}</span>
                                </div>
                                <div className="flex items-center ml-3 md:ml-4">
                                    {answered && reveal && reveal.correct_answer === letter && (
                                        <div className="flex items-center gap-1 md:gap-1.5 animate-[pop_0.3s_ease-out]">
                                            <span className="text-[9px] md:text-[10px] text-emerald-600 dark:text-emerald-400 uppercase tracking-tight">Correct</span>
                                            <GraduationCap className="w-4 h-4 md:w-5 md:h-5 text-emerald-600 dark:text-emerald-400" />
                                        </div>
                                    )}
                                    {answered === letter && reveal && reveal.correct_answer !== letter && (
                                        <div className="flex items-center gap-1 md:gap-1.5 animate-[shake_0.4s_ease-in-out]">
                                            <span className="text-[9px] md:text-[10px] text-rose-600 dark:text-rose-400 uppercase tracking-tight">Wrong</span>
                                            <X className="w-3.5 h-3.5 md:w-4 md:h-4 text-rose-500 dark:text-rose-400" />
                                        </div>
                                    )}
                                </div>
                            </div>
                        </button>
                    );
                })}
            </div>

            {hasCompletedResult && (
                <button
                    onClick={() => {
                        playSound("tap");
                        if (navigator.vibrate) navigator.vibrate(15);
                        onOpenReview();
                    }}
                    className="mt-3 w-full flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl
                        bg-primary/8 dark:bg-primary/10
                        hover:bg-primary/12 dark:hover:bg-primary/15
                        transition-colors"
                >
                    <span className="flex items-center gap-2 min-w-0">
                        <span className="shrink-0 h-7 w-7 rounded-full bg-primary/15 flex items-center justify-center">
                            <BookOpen className="h-3.5 w-3.5 text-primary" />
                        </span>
                        <span className="text-[12px] md:text-[13px] font-bold text-foreground truncate">
                            Review past mistakes
                        </span>
                    </span>
                    <ChevronRight className="h-4 w-4 text-primary shrink-0" />
                </button>
            )}

            <div className="flex items-center justify-center gap-2 md:gap-3 w-full mt-3 md:mt-4">
                <button
                    onClick={onPrev}
                    disabled={idx === 0}
                    className="inline-flex items-center justify-center gap-1 md:gap-2 px-4 md:px-6 h-10 md:h-11 rounded-lg md:rounded-xl bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 transition-all font-semibold disabled:opacity-30 disabled:cursor-not-allowed text-xs md:text-sm"
                >
                    <ChevronLeft size={16} /> Previous
                </button>
                {idx >= total - 1 ? (
                    <button
                        onClick={onFinish}
                        className="inline-flex items-center justify-center gap-1 md:gap-2 px-6 md:px-8 h-10 md:h-11 rounded-lg md:rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition-all font-semibold active:scale-[0.98] text-xs md:text-sm"
                    >
                        Finish paper <ChevronRight size={16} />
                    </button>
                ) : (
                    <button
                        onClick={onNext}
                        className="inline-flex items-center justify-center gap-1 md:gap-2 px-6 md:px-8 h-10 md:h-11 rounded-lg md:rounded-xl bg-primary hover:opacity-90 text-primary-foreground transition-all font-semibold active:scale-[0.98] text-xs md:text-sm"
                    >
                        Next <ChevronRight size={16} />
                    </button>
                )}
            </div>
        </div>
    );
}