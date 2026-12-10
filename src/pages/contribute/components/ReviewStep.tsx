// src/pages/contribute/components/ReviewStep.tsx

"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Eye, CheckCircle2, Loader2, Send } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { playSound } from "@/lib/soundManager";
import type { DraftQuiz, Mode } from "../types";

interface Props {
    draft: DraftQuiz;
    submitting: boolean;
    onSubmit: () => Promise<void>;
    mode: Mode | null;
    selectedQuizId: string | null;
}

type ExistingSummary = {
    title: string;
    course: string | null;
    unit: string | null;
    unit_code: string | null;
    topic: string | null;
    question_count: number | null;
} | null;

export function ReviewStep({
    draft,
    submitting,
    onSubmit,
    mode,
    selectedQuizId,
}: Props) {
    const [previewQuestion, setPreviewQuestion] = useState<number | null>(null);
    const [existing, setExisting] = useState<ExistingSummary>(null);

    /* When adding to an existing quiz, fetch its real metadata */
    useEffect(() => {
        if (mode !== "existing" || !selectedQuizId) {
            setExisting(null);
            return;
        }
        let cancelled = false;
        (async () => {
            const { data } = await supabase
                .from("quizzes")
                .select("title, course, unit, unit_code, topic, question_count")
                .eq("id", selectedQuizId)
                .maybeSingle();
            if (!cancelled) setExisting((data ?? null) as ExistingSummary);
        })();
        return () => { cancelled = true; };
    }, [mode, selectedQuizId]);

    const isExisting = mode === "existing";

    const title = isExisting ? (existing?.title ?? "Loading…") : (draft.title || "—");
    const course = isExisting ? (existing?.course ?? "—") : (draft.course || "—");
    const unit = isExisting ? (existing?.unit ?? "—") : (draft.unit || "—");
    const unitCode = isExisting ? (existing?.unit_code ?? null) : (draft.unit_code || null);
    const topic = isExisting ? (existing?.topic ?? null) : (draft.topic || null);
    const existingCount = existing?.question_count ?? 0;
    const newTotal = isExisting ? existingCount + draft.questions.length : draft.questions.length;

    return (
        <div className="space-y-5">
            {/* Target banner */}
            <div className="rounded-2xl bg-blue-50 dark:bg-blue-500/10 p-4">
                <p className="text-[10.5px] font-bold uppercase tracking-wider
                              text-blue-700 dark:text-blue-300">
                    {isExisting ? "Adding to existing unit" : "Creating new unit"}
                </p>
                <p className="text-[13px] font-bold text-slate-900 dark:text-white mt-1.5">
                    {title}
                </p>
                {isExisting && (
                    <p className="text-[10.5px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                        This unit will grow from <strong>{existingCount}</strong> to{" "}
                        <strong>{newTotal}</strong> questions.
                    </p>
                )}
            </div>

            {/* Summary */}
            <div className="rounded-2xl bg-white dark:bg-[#161b22] p-5 space-y-3">
                <h2 className="text-[13px] font-bold text-slate-900 dark:text-white">
                    Summary
                </h2>
                <div className="space-y-2.5">
                    <Row label="Title" value={title} />
                    <Row label="Course" value={course} />
                    {!isExisting && (
                        <Row label="Type" value={draft.quiz_type.toUpperCase()} />
                    )}
                    <Row label="Unit" value={unit} />
                    {unitCode && <Row label="Code" value={unitCode} />}
                    {topic && <Row label="Topic" value={topic} />}
                    <Row
                        label={isExisting ? "New questions" : "Questions"}
                        value={`${draft.questions.length} ${draft.questions.length === 1 ? "question" : "questions"}`}
                        accent={!isExisting && draft.questions.length >= 50}
                    />
                    {!isExisting && (
                        <Row label="Access" value={draft.is_free ? "Free" : "Premium"} />
                    )}
                </div>
            </div>

            {/* Milestone callout — only for new units */}
            {!isExisting && draft.questions.length >= 50 && (
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50
                               dark:from-amber-500/10 dark:to-orange-500/10
                               p-4 flex items-start gap-3"
                >
                    <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                        <p className="text-[11.5px] font-bold text-amber-900 dark:text-amber-200">
                            Milestone bonus unlocked
                        </p>
                        <p className="text-[10.5px] text-amber-700/80 dark:text-amber-300/80 mt-1 leading-relaxed">
                            Your quiz will pay you <strong>+100 coins</strong> the moment it
                            hits 50 questions, plus recurring earnings from every student interaction.
                        </p>
                    </div>
                </motion.div>
            )}

            {/* Preview questions */}
            <div className="rounded-2xl bg-white dark:bg-[#161b22] p-5 space-y-3">
                <div className="flex items-center justify-between">
                    <h2 className="text-[13px] font-bold text-slate-900 dark:text-white">
                        Questions preview
                    </h2>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {draft.questions.length} new
                    </span>
                </div>
                <div className="space-y-2 max-h-80 overflow-y-auto no-scrollbar">
                    {draft.questions.map((q, idx) => {
                        const isPreviewing = previewQuestion === idx;
                        return (
                            <div
                                key={q.tempId}
                                className="rounded-xl bg-slate-50 dark:bg-[#0d1117] p-3"
                            >
                                <button
                                    onClick={() => {
                                        playSound("ui-tap");
                                        setPreviewQuestion(isPreviewing ? null : idx);
                                    }}
                                    className="w-full flex items-start gap-2.5 text-left"
                                >
                                    <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 mt-0.5 tabular-nums shrink-0">
                                        {idx + 1}.
                                    </span>
                                    <p className="text-[11.5px] font-semibold text-slate-800 dark:text-slate-200 flex-1 min-w-0 line-clamp-2">
                                        {q.question_text}
                                    </p>
                                    <Eye className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                                </button>
                                {isPreviewing && (
                                    <div className="mt-2.5 space-y-1.5">
                                        {(["A", "B", "C", "D"] as const).map((letter) => {
                                            const key = `option_${letter.toLowerCase()}` as keyof typeof q;
                                            return (
                                                <div key={letter} className="flex items-start gap-2 text-[10.5px]">
                                                    <span className={`shrink-0 font-bold w-4 h-4 rounded flex items-center justify-center ${q.correct_answer === letter
                                                        ? "bg-emerald-600 text-white"
                                                        : "bg-slate-200 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400"
                                                        }`}>
                                                        {letter}
                                                    </span>
                                                    <span className="text-slate-700 dark:text-slate-300 leading-snug">
                                                        {String(q[key])}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                        {q.explanation && (
                                            <p className="text-[10.5px] italic text-slate-500 dark:text-slate-400
                                                          mt-2 leading-relaxed">
                                                {q.explanation}
                                            </p>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Submit */}
            <div className="space-y-2">
                <button
                    onClick={() => {
                        playSound("ui-tap");
                        onSubmit();
                    }}
                    disabled={submitting}
                    className="w-full h-12 rounded-xl bg-blue-600 text-white
                               text-sm font-bold
                               flex items-center justify-center gap-2
                               active:scale-[0.97] transition-transform
                               disabled:opacity-50"
                    style={{ touchAction: "manipulation" }}
                >
                    {submitting ? (
                        <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Publishing…
                        </>
                    ) : (
                        <>
                            <Send className="w-4 h-4" />
                            {isExisting ? "Add questions" : "Publish quiz"}
                        </>
                    )}
                </button>
                <p className="text-[10px] text-center text-slate-500 dark:text-slate-400 leading-relaxed px-2">
                    By publishing, you confirm these questions are your original work
                    and free of clinical errors.
                </p>
            </div>
        </div>
    );
}

function Row({
    label,
    value,
    accent = false,
}: {
    label: string;
    value: string;
    accent?: boolean;
}) {
    return (
        <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                {label}
            </span>
            <span className={`text-[11.5px] font-bold text-right break-words
                              ${accent ? "text-amber-600 dark:text-amber-400" : "text-slate-900 dark:text-white"}`}>
                {value}
            </span>
        </div>
    );
}