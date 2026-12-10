// src/pages/quiz/components/QuizHeader.tsx

"use client";

import { ChevronLeft, ChevronRight, Timer, CheckCircle2 } from "lucide-react";
import Countdown from "react-countdown";
import { cn } from "@/lib/utils";
import { MyQuestionsButton } from "./MyQuestionsButton";
import type { Question } from "../types";
import { TIMER_DURATION } from "../types";

interface QuizCreator {
    user_id: string;
    name: string | null;
    avatar_url: string | null;
    contributor_tier: string | null;
    nck_license_verified: boolean | null;
    is_verified_contributor: boolean | null;
}

interface Props {
    unit: string | null;
    quizCreator: QuizCreator | null;
    onBack: () => void;
    onOpenOwnerProfile: () => void;
    currentQuestionIndex: number;
    answers: Record<string, string>;
    questionsTotal: number;
    filteredQuestions: Question[];
    isPremium: boolean;
    totalQuestions: number;
    timerEnd: number | null;
    onTimerComplete: () => void;
    stripRef: React.RefObject<HTMLDivElement>;
    onJumpToIndex: (idx: number) => void;
    isLocked: (idx: number) => boolean;
    onOpenProgressOverlay: () => void;
    myCount: number;
    onJumpToMine: () => void;
}

export function QuizHeader({
    unit, quizCreator, onBack, onOpenOwnerProfile,
    currentQuestionIndex, answers, questionsTotal, filteredQuestions,
    isPremium, totalQuestions, timerEnd, onTimerComplete,
    stripRef, onJumpToIndex, isLocked, onOpenProgressOverlay,
    myCount, onJumpToMine,
}: Props) {
    const answeredCount = Object.keys(answers).length;
    const answeredRatio = answeredCount / Math.max(filteredQuestions.length, 1);
    const answeredTone = cn(
        answeredRatio < 0.5
            ? "text-red-500"
            : answeredRatio < 0.7
                ? "text-amber-500"
                : "text-emerald-500"
    );

    return (
        <header className="shrink-0 w-full border-0 bg-background/95 backdrop-blur-sm z-30">
            <div className="w-full px-3 md:px-4 lg:px-5 py-2.5 md:py-2 space-y-1.5 md:space-y-2">

                {/* ───────── Row 1 ───────── */}
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-1 md:gap-3 min-w-0">
                    {/* Left: back + title + owner */}
                    <div className="flex items-start gap-1.5 md:gap-2 min-w-0 md:flex-1">
                        <button
                            onClick={onBack}
                            aria-label="Back"
                            className="p-1.5 md:p-2 -ml-1 rounded-full hover:bg-muted transition-colors shrink-0"
                        >
                            <ChevronLeft className="h-4 w-4 md:h-5 md:w-5" />
                        </button>

                        <div className="min-w-0 flex-1">
                            <h1 className="break-words font-bold text-base md:text-lg lg:text-xl leading-tight">
                                {unit}
                            </h1>

                            {quizCreator?.name && (
                                <button
                                    onClick={onOpenOwnerProfile}
                                    className="mt-0.5 md:mt-1 flex items-center gap-1.5 md:gap-2 flex-wrap text-left
                                               rounded-lg -mx-1 px-1 py-0.5
                                               hover:bg-muted/50 active:scale-[0.985] transition-all"
                                >
                                    {quizCreator.avatar_url ? (
                                        <img
                                            src={quizCreator.avatar_url}
                                            alt={quizCreator.name}
                                            className="h-6 w-6 md:h-7 md:w-7 rounded-full object-cover shrink-0 ring-1 ring-border"
                                            onError={(e) => (e.currentTarget.style.display = "none")}
                                        />
                                    ) : (
                                        <span className="h-6 w-6 md:h-7 md:w-7 rounded-full bg-muted flex items-center justify-center
                                                         text-[10px] md:text-[11px] font-bold text-muted-foreground shrink-0 ring-1 ring-border">
                                            {quizCreator.name.charAt(0).toUpperCase()}
                                        </span>
                                    )}
                                    <span className="text-[12px] md:text-[13px] font-semibold text-muted-foreground truncate max-w-[140px] md:max-w-[180px]">
                                        by {quizCreator.name}
                                    </span>
                                    {quizCreator.contributor_tier === "gold" && (
                                        <span className="text-[9px] md:text-[10px] font-bold uppercase tracking-wider px-1.5 md:px-2 py-0.5 rounded-full
                                                         bg-amber-100 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300">
                                            Gold
                                        </span>
                                    )}
                                    {quizCreator.nck_license_verified && (
                                        <span className="text-[9px] md:text-[10px] font-bold uppercase tracking-wider px-1.5 md:px-2 py-0.5 rounded-full
                                                         bg-blue-100 text-blue-700 dark:bg-blue-400/10 dark:text-blue-300">
                                            NCK ✓
                                        </span>
                                    )}
                                    {quizCreator.is_verified_contributor && (
                                        <CheckCircle2
                                            size={16}
                                            strokeWidth={2.4}
                                            className="text-emerald-500 shrink-0 md:w-5 md:h-5"
                                            aria-label="Verified contributor"
                                        />
                                    )}
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Right: compact stats (desktop only) */}
                    <div className="hidden md:flex items-center gap-2 shrink-0
                                    rounded-lg bg-muted/40 dark:bg-white/[0.04] px-3 py-1.5">
                        <span className="text-[12px] font-semibold text-muted-foreground tabular-nums">
                            Q{currentQuestionIndex + 1}
                            <span className="text-muted-foreground/60"> / </span>
                            {filteredQuestions.length}
                        </span>
                        <span className="h-3 w-px bg-border" aria-hidden />
                        <span className={cn("text-[12px] font-bold tabular-nums", answeredTone)}>
                            {answeredCount} answered
                        </span>
                        {isPremium && totalQuestions > 0 && (
                            <>
                                <span className="h-3 w-px bg-border" aria-hidden />
                                <span className="text-[12px] font-semibold text-muted-foreground tabular-nums">
                                    {totalQuestions} total
                                </span>
                            </>
                        )}
                    </div>

                    {/* Mobile stats line (unchanged behaviour, tighter type) */}
                    <p className="md:hidden text-muted-foreground text-[12px] leading-tight pl-8">
                        Question {currentQuestionIndex + 1} of {filteredQuestions.length}
                        {" · "}
                        <span className={answeredTone}>{answeredCount} answered</span>
                        {isPremium && totalQuestions > 0 && <> · {totalQuestions} total</>}
                    </p>
                </div>

                {/* ───────── Row 2 ───────── */}
                <div className="flex items-center justify-between gap-1.5 md:gap-3">
                    {/* Timer — compact on desktop */}
                    <Countdown
                        date={timerEnd ?? new Date().getTime() + TIMER_DURATION}
                        onComplete={onTimerComplete}
                        renderer={({ hours, minutes, seconds }) => (
                            <div className="flex items-center gap-1 md:gap-1.5 bg-red-50 dark:bg-red-900/20
                                            px-2 md:px-2.5 py-1 md:py-1.5 rounded-lg shrink-0">
                                <Timer className="w-3 h-3 md:w-3.5 md:h-3.5 text-red-600 dark:text-red-400 animate-pulse" />
                                <div className="flex items-center font-mono text-[11px] md:text-sm text-red-600 dark:text-red-400 tabular-nums">
                                    <span>{String(hours).padStart(2, "0")}</span>
                                    <span className="mx-0.5">:</span>
                                    <span>{String(minutes).padStart(2, "0")}</span>
                                    <span className="mx-0.5">:</span>
                                    <span>{String(seconds).padStart(2, "0")}</span>
                                </div>
                            </div>
                        )}
                    />

                    {/* Right cluster: Mine + strip + chevron */}
                    <div className="flex items-center gap-1.5 md:gap-2 min-w-0 flex-1 justify-end">
                        <MyQuestionsButton onClick={onJumpToMine} count={myCount} />

                        <div
                            ref={stripRef}
                            className="flex items-center gap-1.5 min-w-0 flex-1 justify-start
                                       h-10 md:h-11 overflow-x-auto scrollbar-hide scroll-smooth
                                       cursor-grab active:cursor-grabbing select-none"
                            onPointerDown={(e) => {
                                const el = e.currentTarget;
                                const startX = e.clientX;
                                const startScroll = el.scrollLeft;
                                let moved = false;
                                const onMove = (ev: PointerEvent) => {
                                    const dx = ev.clientX - startX;
                                    if (Math.abs(dx) > 4) moved = true;
                                    el.scrollLeft = startScroll - dx;
                                };
                                const onUp = () => {
                                    el.removeEventListener("pointermove", onMove);
                                    el.removeEventListener("pointerup", onUp);
                                    el.removeEventListener("pointercancel", onUp);
                                    if (moved) el.dataset.dragged = "1";
                                };
                                el.addEventListener("pointermove", onMove);
                                el.addEventListener("pointerup", onUp);
                                el.addEventListener("pointercancel", onUp);
                            }}
                        >
                            {filteredQuestions.map((q, idx) => {
                                const isAnswered = !!answers[q.id];
                                const isCurrent = idx === currentQuestionIndex;
                                const locked = isLocked(idx);
                                return (
                                    <button
                                        key={q.id}
                                        data-strip-idx={idx}
                                        onClick={() => {
                                            if (stripRef.current?.dataset.dragged === "1") {
                                                delete stripRef.current.dataset.dragged;
                                                return;
                                            }
                                            onJumpToIndex(idx);
                                        }}
                                        className={cn(
                                            "shrink-0 flex items-center justify-center rounded-full transition-all duration-300",
                                            isCurrent
                                                ? "w-7 h-7 md:w-8 md:h-8 bg-indigo-600 text-white ring-2 ring-indigo-500 ring-offset-2 ring-offset-background"
                                                : "w-6 h-6",
                                            locked
                                                ? "bg-amber-100 text-amber-600 dark:bg-amber-900/30"
                                                : isAnswered
                                                    ? "bg-emerald-500 text-white"
                                                    : "bg-muted text-muted-foreground hover:bg-muted/70"
                                        )}
                                        aria-label={`Go to question ${idx + 1}`}
                                    >
                                        {idx + 1}
                                    </button>
                                );
                            })}
                        </div>

                        <button
                            onClick={onOpenProgressOverlay}
                            className="shrink-0 flex items-center justify-center w-8 h-8 rounded-full
                                       bg-indigo-600 hover:bg-indigo-700 text-white active:scale-95"
                            aria-label="Open full progress"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {/* ───────── Progress bar ───────── */}
                <div className="h-[2px] bg-muted -mx-3 md:-mx-4 lg:-mx-5 mt-0.5 md:mt-1">
                    <div
                        className="h-full bg-blue-600 transition-all duration-500 ease-out"
                        style={{ width: `${(answeredCount / Math.max(questionsTotal, 1)) * 100}%` }}
                    />
                </div>
            </div>
        </header>
    );
}