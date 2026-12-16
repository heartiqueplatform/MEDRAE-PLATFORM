// src/components/simulation/panels/DonePanel.tsx
import { memo } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
    ArrowRight,
    CheckCircle2,
    FastForward,
    FileCheck,
    Flag,
    RefreshCw,
    RotateCcw,
    Trophy,
    X,
    XCircle,
} from "lucide-react";
import { AuditCard } from "./AuditCard";
import type { SimulationQuestion } from "../types";

type Props = {
    questions: SimulationQuestion[];
    answers: Record<string, string>;
    flags: string[];
    skipped: string[];
    pendingAction: "submit" | "reset";
    isSubmitting: boolean;
    onCancel: () => void;
    onConfirm: () => void;
};

export const DonePanel = memo(function DonePanel({
    questions,
    answers,
    flags,
    skipped,
    pendingAction,
    isSubmitting,
    onCancel,
    onConfirm,
}: Props) {
    const answered = questions.filter((q) => answers[q.id]);
    const unanswered = questions.filter((q) => !answers[q.id]);
    const flaggedQs = questions.filter((q) => flags.includes(q.id));
    const skippedQs = questions.filter((q) => skipped.includes(q.id));

    const correctCount = questions.reduce(
        (count, q) => (answers[q.id] === q.correct_answer ? count + 1 : count),
        0
    );
    const percentageScore = questions.length
        ? ((correctCount / questions.length) * 100).toFixed(2)
        : "0.00";

    return (
        <div className="min-h-screen w-full bg-[#F8FAFC] dark:bg-background px-2 py-4 md:px-4 md:py-8 font-sans">
            <div className="max-w-4xl mx-auto space-y-5 md:space-y-8">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 md:gap-4">
                    <div>
                        <div className="flex items-center gap-2 text-blue-600 font-bold tracking-widest uppercase text-[10px] mb-1">
                            <FileCheck className="w-4 h-4" /> Final Audit Phase
                        </div>
                        <h2 className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                            Review Before You{" "}
                            <span
                                className={
                                    pendingAction === "submit"
                                        ? "text-green-600"
                                        : "text-rose-600"
                                }
                            >
                                {pendingAction === "submit" ? "Submit" : "Reset"}
                            </span>
                        </h2>
                    </div>
                    <Button
                        variant="ghost"
                        size="sm"
                        disabled={isSubmitting}
                        className="rounded-xl border-0 bg-slate-100 dark:bg-slate-800 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50"
                        onClick={onCancel}
                    >
                        <X className="w-4 h-4 mr-2" /> Cancel Request
                    </Button>
                </div>

                <Card className="border-0 shadow-none bg-white dark:bg-muted/30 rounded-2xl">
                    <CardContent className="p-5 md:p-6 flex flex-col md:flex-row items-start md:items-center gap-4">
                        <div className="bg-amber-50 dark:bg-amber-950/30 p-3 rounded-2xl shrink-0">
                            <Trophy className="w-7 h-7 text-amber-500" />
                        </div>
                        <div className="space-y-1.5">
                            <h4 className="text-slate-900 dark:text-white font-bold text-base md:text-lg">
                                Knowledge Refinement
                            </h4>
                            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                                Every challenge you face is an opportunity to grow. Take a
                                moment to reflect on your progress. Remember, true learning is
                                not only about the final score but the effort, perseverance, and
                                insight gained along the way.
                            </p>
                        </div>
                    </CardContent>
                </Card>

                {pendingAction === "submit" && (
                    <div className="bg-white dark:bg-muted/30 rounded-2xl p-5 md:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                            <div className="w-14 h-14 md:w-16 md:h-16 rounded-full border-4 border-blue-500 flex items-center justify-center text-blue-600 text-sm md:text-base">
                                {percentageScore}%
                            </div>
                            <div>
                                <h3 className="text-lg md:text-xl font-bold text-slate-900 dark:text-white">
                                    Score Preview
                                </h3>
                                <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400">
                                    Based on your current responses
                                </p>
                            </div>
                        </div>
                        <div className="text-xl md:text-2xl text-slate-900 dark:text-white tracking-tighter">
                            {correctCount}{" "}
                            <span className="text-slate-300 dark:text-slate-600">/</span>{" "}
                            {questions.length} Questions
                        </div>
                    </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-5">
                    <AuditCard
                        title="Answered"
                        count={answered.length}
                        icon={<CheckCircle2 className="w-4 h-4" />}
                        color="green"
                        list={answered}
                        answers={answers}
                    />
                    <AuditCard
                        title="Unanswered"
                        count={unanswered.length}
                        icon={<XCircle className="w-4 h-4" />}
                        color="rose"
                        list={unanswered}
                    />
                    <AuditCard
                        title="Flagged"
                        count={flaggedQs.length}
                        icon={<Flag className="w-4 h-4" />}
                        color="amber"
                        list={flaggedQs}
                    />
                    <AuditCard
                        title="Skipped"
                        count={skippedQs.length}
                        icon={<FastForward className="w-4 h-4" />}
                        color="blue"
                        list={skippedQs}
                    />
                </div>

                <div className="flex justify-center pt-2">
                    <Button
                        size="lg"
                        disabled={isSubmitting}
                        className={`w-full md:w-auto md:min-w-[320px] h-14 md:h-16 px-8 rounded-2xl text-base md:text-lg font-bold transition-all border-0 ${isSubmitting
                            ? "bg-slate-300 dark:bg-slate-700 text-slate-500 cursor-not-allowed"
                            : pendingAction === "submit"
                                ? "bg-blue-600 hover:bg-green-600 text-white"
                                : "bg-rose-600 hover:bg-rose-700 text-white"
                            }`}
                        onClick={onConfirm}
                    >
                        {isSubmitting ? (
                            <>
                                <RefreshCw className="ml-0 mr-2 w-5 h-5 animate-spin" />
                                {pendingAction === "submit"
                                    ? "Submitting & Generating PDF..."
                                    : "Resetting..."}
                            </>
                        ) : pendingAction === "submit" ? (
                            <>
                                Confirm Final Submission{" "}
                                <ArrowRight className="ml-2 w-5 h-5" />
                            </>
                        ) : (
                            <>
                                Reset All Progress <RotateCcw className="ml-2 w-5 h-5" />
                            </>
                        )}
                    </Button>
                </div>
            </div>
        </div>
    );
});