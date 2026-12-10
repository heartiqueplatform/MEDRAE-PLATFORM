// src/pages/quiz/components/QuestionCard.tsx

"use client";

import {
    BookOpen, GraduationCap, X, Volume2, VolumeX,
    RotateCcw, TimerReset, AlertCircle, CheckCircle2,
    ChevronLeft, ChevronRight, Sparkles
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AuthorActions } from "./AuthorActions";
import type { Question, QuestionCreator } from "../types";

interface Props {
    q: Question;
    displayIndex: number;
    totalQuestions: number;
    quizCreator: { user_id: string } | null;
    selectedAnswer: string | undefined;
    showFeedback: boolean;
    isMine: boolean;
    isMuted: boolean;
    resetting: boolean;
    // handlers
    onSelectOption: (letter: string) => void;
    onPrev: () => void;
    onNext: () => void;
    onSkipToNextUnanswered: (() => void) | null;
    onShowRationale: () => void;
    onEdit: () => void;
    onDelete: () => void;
    onToggleMute: () => void;
    onReset: () => void;
    onResetTimer: () => void;
    onReport: () => void;
    onOpenCreatorProfile: (userId: string) => void;
    onSubmitQuiz: React.ReactNode;         // <SubmitQuizButton />
    isFirst: boolean;
    isLast: boolean;
    isPremium: boolean;
    onUnlockClick: () => void;
    showPremiumUnlock: boolean;            // replaces the current Q19 logic
}

export function QuestionCard({
    q, displayIndex, totalQuestions, quizCreator,
    selectedAnswer, showFeedback, isMine, isMuted, resetting,
    onSelectOption, onPrev, onNext, onSkipToNextUnanswered,
    onShowRationale, onEdit, onDelete, onToggleMute,
    onReset, onResetTimer, onReport, onOpenCreatorProfile,
    onSubmitQuiz, isFirst, isLast, isPremium, onUnlockClick,
    showPremiumUnlock,
}: Props) {
    const showContributedChip =
        q.creator && quizCreator && q.creator.user_id !== quizCreator.user_id;

    return (
        <div
            className={cn(
                "flex flex-col px-4 md:px-4 py-4 md:py-5 transition-colors duration-300 h-full",
                "rounded-none md:rounded-2xl bg-white dark:bg-[#161b22]",
                "text-slate-900 dark:text-slate-100"
            )}
        >
            {/* ── Question text + answered badge ── */}
            <div className="flex items-start justify-between gap-2 mb-1">
                <p className="font-bold leading-relaxed text-sm md:text-base">
                    Q{displayIndex + 1}: {q.question_text}
                </p>
                {selectedAnswer && (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full
                                     bg-slate-100 dark:bg-white/[0.06]
                                     text-slate-500 dark:text-slate-400 shrink-0 mt-0.5">
                        Answered
                    </span>
                )}
            </div>

            {/* ── Contributed-by chip ── */}
            {showContributedChip && (
                <button
                    onClick={() => {
                        if (!q.creator?.user_id) return;
                        if (navigator.vibrate) navigator.vibrate(15);
                        onOpenCreatorProfile(q.creator.user_id);
                    }}
                    className="mb-2 inline-flex items-center gap-1.5 rounded-full
                               bg-slate-50 dark:bg-white/[0.04]
                               pl-1 pr-2.5 py-1
                               hover:bg-slate-100 dark:hover:bg-white/[0.08]
                               active:scale-[0.98] transition-all touch-manipulation self-start"
                >
                    {q.creator!.avatar_url ? (
                        <img
                            src={q.creator!.avatar_url}
                            alt={q.creator!.name ?? "Contributor"}
                            className="h-5 w-5 rounded-full object-cover shrink-0 ring-1 ring-slate-200 dark:ring-white/[0.08]"
                            onError={(e) => (e.currentTarget.style.display = "none")}
                        />
                    ) : (
                        <span className="h-5 w-5 rounded-full bg-slate-200 dark:bg-white/[0.08]
                                         flex items-center justify-center shrink-0
                                         text-[9px] font-bold text-slate-500 dark:text-slate-400
                                         ring-1 ring-slate-200 dark:ring-white/[0.08]">
                            {(q.creator!.name ?? "?").charAt(0).toUpperCase()}
                        </span>
                    )}
                    <span className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 truncate max-w-[140px]">
                        Contributed by {q.creator!.name ?? "a contributor"}
                    </span>
                    {q.creator!.contributor_tier === "gold" && (
                        <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full
                                         bg-amber-100 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300">
                            Gold
                        </span>
                    )}
                    {q.creator!.is_verified_contributor && (
                        <CheckCircle2 size={13} strokeWidth={2.5} className="text-emerald-500 shrink-0" />
                    )}
                </button>
            )}

            {/* ── Author actions (edit / delete) ── */}
            {isMine && (
                <AuthorActions onEdit={onEdit} onDelete={onDelete} />
            )}

            {/* ── Options ── */}
            <div className="space-y-1.5 md:space-y-2 text-sm">
                {(["A", "B", "C", "D"] as const).map((letter) => {
                    const optionText = q[`option_${letter.toLowerCase()}` as keyof Question] as string;
                    const correct = q.correct_answer === letter;
                    return (
                        <button
                            key={letter}
                            className={`w-full text-left px-0 md:px-4 py-2.5 md:py-3 rounded-none md:rounded-md font-semibold
                                        transition-all duration-150
                                        ${selectedAnswer ? "cursor-default opacity-95" : "cursor-pointer"}`}
                            onClick={() => onSelectOption(letter)}
                        >
                            <div
                                className={`flex justify-between items-center gap-2
                                    min-h-[48px] md:min-h-[52px]
                                    py-2 px-3 md:px-4 rounded-lg transition-colors duration-200
                                    ${!selectedAnswer
                                        ? "bg-slate-50 dark:bg-white/[0.04] active:bg-slate-100 dark:active:bg-white/[0.08]"
                                        : "bg-slate-50 dark:bg-white/[0.04]"}
                                    ${selectedAnswer && q.correct_answer !== letter && selectedAnswer !== letter
                                        ? "opacity-50" : "opacity-100"}`}
                            >
                                <div className="flex items-center gap-2 md:gap-3">
                                    <span className={`text-xs font-bold w-5 h-5 md:w-6 md:h-6 flex items-center justify-center rounded-md border transition-colors duration-300
                                        ${selectedAnswer && q.correct_answer === letter
                                            ? "bg-emerald-500 border-0 text-white"
                                            : selectedAnswer === letter && q.correct_answer !== letter
                                                ? "bg-rose-500 border-0 text-white"
                                                : "bg-slate-100 dark:bg-slate-700 border-0 text-slate-500 dark:text-slate-400"}`}>
                                        {letter}
                                    </span>
                                    <span className="text-xs md:text-sm font-medium text-slate-700 dark:text-slate-200">
                                        {optionText}
                                    </span>
                                </div>
                                <div className="flex items-center ml-3 md:ml-4">
                                    {selectedAnswer && correct && (
                                        <div className="flex items-center gap-1 md:gap-1.5 animate-[pop_0.3s_ease-out]">
                                            <span className="text-[9px] md:text-[10px] text-emerald-600 dark:text-emerald-400 uppercase tracking-tight">Correct</span>
                                            <GraduationCap className="w-4 h-4 md:w-5 md:h-5 text-emerald-600 dark:text-emerald-400" />
                                        </div>
                                    )}
                                    {selectedAnswer === letter && !correct && (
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

            {/* ── Next / Prev / Submit ── */}
            <div className="flex items-center justify-center gap-2 md:gap-3 w-full mt-3 md:mt-0">
                <button
                    onClick={onPrev}
                    disabled={isFirst}
                    className="inline-flex items-center justify-center gap-1 md:gap-2 px-4 md:px-6 h-10 md:h-11 rounded-lg md:rounded-xl
                               bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200
                               hover:bg-gray-50 dark:hover:bg-gray-800
                               active:bg-gray-100 dark:active:bg-gray-700
                               transition-all font-semibold shadow-sm
                               disabled:opacity-30 disabled:cursor-not-allowed text-xs md:text-sm"
                >
                    <ChevronLeft size={16} />
                    <span>Previous</span>
                </button>
                <button
                    onClick={showPremiumUnlock ? onUnlockClick : onNext}
                    disabled={isLast && !showPremiumUnlock}
                    className={cn(
                        // base — flexible on any screen
                        "inline-flex items-center justify-center gap-1 md:gap-2",
                        "px-3 sm:px-4 md:px-8 h-10 md:h-11",
                        "rounded-lg md:rounded-xl transition-all font-semibold shadow-sm active:scale-[0.98]",
                        "text-[11px] sm:text-xs md:text-sm",
                        "whitespace-nowrap shrink-0 max-w-full",
                        // color per state
                        showPremiumUnlock
                            ? "bg-amber-500 hover:bg-amber-600 text-white"
                            : "bg-indigo-600 hover:bg-indigo-700 text-white",
                        "disabled:opacity-30 disabled:cursor-not-allowed"
                    )}
                >
                    <span className="truncate">
                        {showPremiumUnlock ? "Unlock 100+ Questions" : isLast ? "Finish" : "Next"}
                    </span>
                    {showPremiumUnlock ? <Sparkles size={16} className="shrink-0" /> : <ChevronRight size={16} className="shrink-0" />}
                </button>
                {onSkipToNextUnanswered && (
                    <button
                        onClick={onSkipToNextUnanswered}
                        className="inline-flex items-center justify-center gap-1 md:gap-2 px-4 md:px-6 h-10 md:h-11 rounded-lg md:rounded-xl transition-all font-semibold shadow-sm active:scale-[0.98] text-xs md:text-sm bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                        <span>Skip</span>
                        <ChevronRight size={16} />
                    </button>
                )}
                {onSubmitQuiz}
            </div>

            {/* ── Utility row (Rationale / Mute / Reset / Timer / Report) ── */}
            <div className="mt-2 md:mt-1 flex flex-wrap items-center justify-between w-full gap-2 md:gap-3 border-0 pt-3 md:pt-4">
                <div className="flex items-center gap-1.5 md:gap-2 w-full flex-wrap">
                    <button
                        onClick={onShowRationale}
                        disabled={!showFeedback}
                        className={`relative flex items-center gap-1 md:gap-2 px-2 md:px-4 py-2 rounded-lg md:rounded-xl border transition-all duration-300 group shadow-sm active:scale-95
                            ${showFeedback
                                ? "bg-white dark:bg-muted/30 border-0 hover:bg-cyan-50 dark:hover:bg-cyan-950/30"
                                : "bg-slate-50 dark:bg-slate-800/50 border-0 opacity-50 cursor-not-allowed"}`}
                    >
                        <BookOpen className={`w-3.5 h-3.5 md:w-4 md:h-4 ${showFeedback ? "text-cyan-600 dark:text-cyan-400" : "text-slate-400"}`} />
                        <span className={`text-[10px] md:text-[11px] font-bold uppercase tracking-[0.1em] ${showFeedback ? "text-slate-700 dark:text-slate-300" : "text-slate-400"}`}>
                            Rationale
                        </span>
                    </button>
                    <button
                        onClick={onToggleMute}
                        className={`ml-auto relative flex items-center gap-1 md:gap-2 px-2 md:px-4 py-2 rounded-lg md:rounded-xl border transition-all duration-300 group shadow-sm active:scale-95
                            ${isMuted
                                ? "bg-slate-50 dark:bg-slate-800/50 border-0"
                                : "bg-white dark:bg-muted/30 border-0"}`}
                    >
                        {isMuted ? (
                            <VolumeX className="w-3.5 h-3.5 md:w-4 md:h-4 text-slate-400 dark:text-slate-500" />
                        ) : (
                            <Volume2 className="w-3.5 h-3.5 md:w-4 md:h-4 text-indigo-500 dark:text-indigo-400" />
                        )}
                        <span className="text-[10px] md:text-[11px] font-bold uppercase tracking-[0.1em] text-slate-700 dark:text-slate-300">
                            {isMuted ? "Muted" : "Audio"}
                        </span>
                    </button>
                </div>
                <div className="flex items-center gap-1.5 md:gap-2 w-full flex-wrap">
                    <button
                        onClick={onReset}
                        disabled={resetting}
                        className={`relative flex items-center gap-1 md:gap-2 px-2 md:px-4 py-2 rounded-lg md:rounded-xl border transition-all duration-300 group shadow-sm
                            ${resetting
                                ? "bg-slate-100 dark:bg-slate-800 border-0 opacity-70 cursor-not-allowed"
                                : "bg-white dark:bg-muted/30 border-0 active:scale-95"}`}
                    >
                        <RotateCcw className="w-3.5 h-3.5 md:w-4 md:h-4 text-slate-600 dark:text-slate-400 group-hover:rotate-[-180deg] transition-transform duration-500" />
                        <span className="text-[10px] md:text-[11px] font-bold uppercase tracking-[0.1em] text-slate-700 dark:text-slate-300">
                            {resetting ? "Resetting..." : "Reset"}
                        </span>
                    </button>
                    <button
                        onClick={onResetTimer}
                        className="flex items-center gap-1 md:gap-2 px-2 md:px-4 py-2 rounded-lg md:rounded-xl bg-green-50 dark:bg-green-900/30 border-0 active:scale-95 transition-all group shadow-sm"
                    >
                        <TimerReset className="w-3.5 h-3.5 md:w-4 md:h-4 text-green-600 dark:text-green-300 group-hover:rotate-[-45deg] transition-transform duration-300" />
                        <span className="text-[10px] md:text-[11px] font-bold uppercase tracking-[0.1em] text-green-700 dark:text-green-300">
                            Timer
                        </span>
                    </button>
                    <button
                        onClick={onReport}
                        className="ml-auto relative flex items-center gap-1 md:gap-2 px-2 md:px-4 py-2 rounded-lg md:rounded-xl border-0 bg-white dark:bg-muted/30 transition-all duration-300 group hover:bg-red-50 dark:hover:bg-red-950/30 shadow-sm active:scale-95"
                    >
                        <AlertCircle className="w-3.5 h-3.5 md:w-4 md:h-4 text-slate-400 dark:text-slate-500 group-hover:text-red-500 transition-colors" />
                        <span className="text-[10px] md:text-[11px] font-bold uppercase tracking-[0.1em] text-slate-600 dark:text-slate-400 group-hover:text-red-700 dark:group-hover:text-red-400">
                            Report
                        </span>
                    </button>
                </div>
            </div>

            <div className="mt-3 flex flex-col items-center gap-3 w-full">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Question {displayIndex + 1} of {totalQuestions}
                </span>
            </div>
        </div>
    );
}