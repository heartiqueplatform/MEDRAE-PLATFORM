// src/pages/last-minute/reader/components/ReaderRetakeScreen.tsx

import { ChevronLeft, CheckCircle2, RotateCcw, Loader2 } from "lucide-react";
import { playSound } from "@/lib/soundManager";
import type { CompletedSummary } from "../readerTypes";
import ResultModal from "@/components/last-minute/ResultModal";
import MistakeReviewModal from "@/components/last-minute/MistakeReviewModal";

interface Props {
    paperTitle: string;
    creatorName: string | null;
    completedSummary: CompletedSummary | null;
    retaking: boolean;
    onBack: () => void;
    onRetake: () => void;
    onBackToDashboard: () => void;
    showResult: boolean;
    setShowResult: (b: boolean) => void;
    showReview: boolean;
    setShowReview: (b: boolean) => void;
    paperId: string | null;
    slug: string | undefined;
    onReviewMistakes: (wrongIndices: number[]) => void;
    onRestart: () => void;
}

export function ReaderRetakeScreen({
    paperTitle, creatorName, completedSummary, retaking,
    onBack, onRetake, onBackToDashboard,
    showResult, setShowResult, showReview, setShowReview,
    paperId, slug, onReviewMistakes, onRestart,
}: Props) {
    return (
        <div className="fixed inset-0 flex flex-col bg-background">
            <header className="shrink-0 w-full flex items-center gap-3 px-3 sm:px-6 py-2.5 sm:py-3
                border-b border-border bg-background/95 backdrop-blur-sm z-30">
                <button
                    onClick={onBack}
                    aria-label="Back"
                    className="p-2 -ml-1 rounded-full hover:bg-muted transition-colors shrink-0"
                >
                    <ChevronLeft className="h-5 w-5" />
                </button>
                <div className="min-w-0 flex-1">
                    <h1 className="text-base sm:text-lg font-bold tracking-tight truncate">
                        {paperTitle}
                    </h1>
                    <p className="text-[11px] text-muted-foreground truncate">
                        Completed · Retake available
                        {creatorName && (
                            <span className="ml-1">· by {creatorName}</span>
                        )}
                    </p>
                </div>
            </header>

            <main className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                <div className="max-w-md mx-auto px-3 py-6 pb-24">
                    <div className="rounded-2xl bg-white dark:bg-muted/40 p-6 text-center">
                        <div className="mx-auto w-16 h-16 rounded-2xl bg-emerald-500/10 flex items-center justify-center mb-4">
                            <CheckCircle2 className="h-8 w-8 text-emerald-500" strokeWidth={2.5} />
                        </div>
                        <p className="text-[10px] uppercase tracking-[0.14em] text-emerald-600 dark:text-emerald-400 mb-1 font-black">
                            Paper completed
                        </p>
                        <h3 className="text-base font-bold mb-1">
                            You already finished this paper
                        </h3>
                        {completedSummary && (
                            <p className="text-sm text-muted-foreground mb-5 tabular-nums font-semibold">
                                Last score:{" "}
                                <span className="text-foreground font-black">
                                    {completedSummary.correct}/{completedSummary.total}
                                </span>
                                {" · "}{completedSummary.pct}%
                            </p>
                        )}

                        <div className="space-y-2">
                            <button
                                onClick={onRetake}
                                disabled={retaking}
                                className="w-full h-12 rounded-2xl bg-primary text-primary-foreground text-sm font-bold active:scale-[0.99] disabled:opacity-60 transition-all flex items-center justify-center gap-2"
                            >
                                {retaking ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                                {retaking ? "Resetting…" : "Retake paper from Q1"}
                            </button>
                            <button
                                onClick={() => setShowResult(true)}
                                className="w-full h-10 rounded-xl bg-muted text-foreground text-sm font-semibold active:scale-[0.99] transition-all flex items-center justify-center gap-2"
                            >
                                View result
                            </button>
                            <button
                                onClick={() => setShowReview(true)}
                                className="w-full h-10 rounded-xl bg-primary/8 dark:bg-primary/10 text-foreground text-sm font-semibold active:scale-[0.99] transition-all flex items-center justify-center gap-2"
                            >
                                Review my mistakes
                            </button>
                            <button
                                onClick={onBackToDashboard}
                                className="w-full h-9 rounded-xl text-xs text-muted-foreground hover:text-foreground transition-colors"
                            >
                                Back to dashboard
                            </button>
                        </div>

                        <p className="mt-4 text-[10px] text-muted-foreground leading-relaxed">
                            Retaking wipes your answers and starts fresh. Your previous score stays saved in history.
                        </p>
                    </div>
                </div>
            </main>

            <ResultModal
                open={showResult}
                paperId={paperId}
                slug={slug ?? ""}
                onClose={() => setShowResult(false)}
                onReviewMistakes={onReviewMistakes}
                onRestart={onRestart}
            />
            <MistakeReviewModal
                open={showReview}
                paperId={paperId}
                onClose={() => setShowReview(false)}
            />
        </div>
    );
}