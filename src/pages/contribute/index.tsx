// src/pages/contribute/index.tsx

"use client";

import { useState, useEffect, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { useUser } from "@supabase/auth-helpers-react";
import { toast } from "sonner";
import { playSound } from "@/lib/soundManager";
import { useHomeRoute } from "@/hooks/useHomeRoute";

import type {
    Step,
    Mode,
    DraftQuiz,
    DraftQuestion,
    EnrollmentStatus,
} from "./types";
import { Gate } from "./components/Gate";
import { StepIndicator } from "./components/StepIndicator";
import { ModeStep } from "./components/ModeStep";
import { UnitPickerStep } from "./components/UnitPickerStep";
import { QuizMetaStep } from "./components/QuizMetaStep";
import { QuestionsStep } from "./components/QuestionsStep";
import { ReviewStep } from "./components/ReviewStep";
import { splitUnitCode } from "./unitCodeOptions";

/* ------------------------------------------------------------------ */
/*  Initial draft                                                     */
/* ------------------------------------------------------------------ */

function emptyQuestion(n: number): DraftQuestion {
    return {
        tempId: `tmp_${Date.now()}_${n}`,
        question_text: "",
        option_a: "",
        option_b: "",
        option_c: "",
        option_d: "",
        correct_answer: "A",
        explanation: "",
        additional: "",
        difficulty: "medium",
        course_tag: "General",
    };
}

function emptyDraft(): DraftQuiz {
    return {
        title: "",
        description: "",
        course: "",
        unit: "",
        unit_code: "",
        topic: "",
        quiz_type: "mcq",
        is_free: false,
        image_url: "",
        accent_color: "blue",
        questions: [emptyQuestion(1)],
        curricula: ["KRCHN"],
    };
}

/* ------------------------------------------------------------------ */
/*  Lightweight loading placeholder — header stays, body shimmers      */
/* ------------------------------------------------------------------ */

function BodySkeleton() {
    return (
        <div className="space-y-4 animate-pulse">
            {/* step indicator bar */}
            <div className="flex items-center gap-2 px-1">
                {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="flex-1 flex items-center gap-2">
                        <div className="h-7 w-7 rounded-full bg-slate-200/70 dark:bg-white/[0.08]" />
                        {i < 3 && <div className="flex-1 h-1 rounded-full bg-slate-200/70 dark:bg-white/[0.08]" />}
                    </div>
                ))}
            </div>
            {/* cards */}
            {[0, 1].map((i) => (
                <div key={i} className="rounded-2xl bg-slate-100/60 dark:bg-white/[0.04] p-4 space-y-3">
                    <div className="h-4 w-1/3 rounded-md bg-slate-200/70 dark:bg-white/[0.08]" />
                    <div className="h-3 w-2/3 rounded-md bg-slate-200/60 dark:bg-white/[0.06]" />
                    <div className="h-20 rounded-xl bg-slate-200/50 dark:bg-white/[0.05]" />
                </div>
            ))}
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Page                                                              */
/* ------------------------------------------------------------------ */

export default function ContributePage() {
    const user = useUser();
    const navigate = useNavigate();
    const home = useHomeRoute();
    const [searchParams] = useSearchParams();

    const editQuestionId = searchParams.get("edit");
    const editQuizId = searchParams.get("quizId");
    const editUnit = searchParams.get("unit");
    const isEditMode = !!editQuestionId;

    const [loading, setLoading] = useState(true);
    const [editLoadFailed, setEditLoadFailed] = useState(false);
    const [status, setStatus] = useState<EnrollmentStatus | null>(null);
    const [enrollmentNotes, setEnrollmentNotes] = useState<string | null>(null);

    const [step, setStep] = useState<Step>(isEditMode ? "questions" : "mode");
    const [mode, setMode] = useState<Mode | null>(isEditMode ? "existing" : null);
    const [selectedQuizId, setSelectedQuizId] = useState<string | null>(
        isEditMode ? editQuizId : null
    );

    const [draft, setDraft] = useState<DraftQuiz>(emptyDraft());
    const [publishing, setPublishing] = useState(false);

    /* ── Load enrollment status ── */
    useEffect(() => {
        if (!user?.id) { setLoading(false); return; }

        let cancelled = false;
        (async () => {
            try {
                const { data, error } = await supabase
                    .from("medrae_stu_enrollments")
                    .select("status, notes")
                    .eq("user_id", user.id)
                    .maybeSingle();

                if (cancelled) return;
                if (error) throw error;

                setStatus((data?.status as EnrollmentStatus) ?? null);
                setEnrollmentNotes(data?.notes ?? null);
            } catch (err) {
                console.warn("[Contribute] enrollment check failed:", err);
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();

        return () => { cancelled = true; };
    }, [user?.id]);

    /* ── Load question for edit mode ── */
    useEffect(() => {
        if (!isEditMode || !editQuestionId || !user?.id) return;

        let cancelled = false;
        (async () => {
            try {
                const { data, error } = await supabase
                    .from("quiz_questions")
                    .select(`
                        id, quiz_id, question_text, option_a, option_b, option_c, option_d,
                        correct_answer, explanation, additional, difficulty, course_tag, created_by
                    `)
                    .eq("id", editQuestionId)
                    .maybeSingle();

                if (cancelled) return;
                if (error) throw error;
                if (!data) {
                    toast.error("That question no longer exists.");
                    setEditLoadFailed(true);
                    return;
                }
                if (data.created_by !== user.id) {
                    toast.error("You can only edit questions you wrote.");
                    setEditLoadFailed(true);
                    return;
                }

                const dq: DraftQuestion = {
                    tempId: data.id,
                    question_text: data.question_text ?? "",
                    option_a: data.option_a ?? "",
                    option_b: data.option_b ?? "",
                    option_c: data.option_c ?? "",
                    option_d: data.option_d ?? "",
                    correct_answer: (data.correct_answer ?? "A") as "A" | "B" | "C" | "D",
                    explanation: data.explanation ?? "",
                    additional: data.additional ?? "",
                    difficulty: (data.difficulty ?? "medium") as "easy" | "medium" | "hard",
                    course_tag: data.course_tag ?? "General",
                };

                setDraft((d) => ({ ...d, questions: [dq] }));
                setSelectedQuizId(data.quiz_id);
                setStep("questions");
            } catch (err: any) {
                console.warn("[Contribute] edit load failed:", err);
                toast.error("Could not load question", { description: err?.message });
                setEditLoadFailed(true);
            }
        })();

        return () => { cancelled = true; };
    }, [isEditMode, editQuestionId, user?.id]);

    /* ── Derived ── */
    const canPublish = status === "approved";
    const isModeValid = mode !== null;

    const isMetaValid =
        mode === "existing"
            ? !!selectedQuizId
            : mode === "nsc"
                ? draft.title.trim().length >= 4 &&
                draft.unit.trim().length > 0
                : mode === "new"
                    ? draft.title.trim().length >= 4 &&
                    draft.course.trim().length > 0 &&
                    draft.unit.trim().length > 0 &&
                    draft.unit_code.trim().length > 0 &&
                    draft.curricula.length > 0 &&
                    splitUnitCode(draft.unit_code) !== null
                    : false;

    const VALID_TAGS = ["BSN", "KRCHN", "KRN"];

    const completedQuestions = draft.questions.filter((q) => {
        return (
            q.question_text.trim() &&
            q.option_a.trim() &&
            q.option_b.trim() &&
            q.option_c.trim() &&
            q.option_d.trim() &&
            q.explanation.trim() &&
            VALID_TAGS.includes(q.course_tag)
        );
    }).length;
    const isQuestionsValid =
        draft.questions.length > 0 &&
        completedQuestions === draft.questions.length;

    /* ── Handlers ── */
    const updateDraft = (patch: Partial<DraftQuiz>) =>
        setDraft((d) => ({ ...d, ...patch }));

    const updateQuestions = (qs: DraftQuestion[]) =>
        setDraft((d) => ({ ...d, questions: qs }));

    const goNext = () => {
        playSound("ui-tap");

        if (step === "mode") {
            if (!isModeValid) { toast.error("Choose how you want to contribute"); return; }
            setStep("meta");
            return;
        }
        if (step === "meta") {
            if (!isMetaValid) { toast.error("Please fill in the required fields"); return; }
            setStep("questions");
            return;
        }
        if (step === "questions") {
            if (!isQuestionsValid) {
                toast.error("Complete all questions first", {
                    description: `${completedQuestions} of ${draft.questions.length} ready (include BSN/KRCHN/KRN on every question)`,
                });
                return;
            }
            setStep("review");
        }
    };

    const goBack = () => {
        playSound("ui-tap");
        if (isEditMode) { navigate(-1); return; }
        if (step === "review") setStep("questions");
        else if (step === "questions") setStep("meta");
        else if (step === "meta") setStep("mode");
        else navigate(home, { replace: true });
    };

    /* ── NSC unit-code generator ── */
    const nextNscCode = async (): Promise<string> => {
        const { data } = await supabase
            .from("quizzes")
            .select("unit_code")
            .like("unit_code", "NSC-%")
            .order("unit_code", { ascending: false })
            .limit(1)
            .maybeSingle();

        let next = 1;
        if (data?.unit_code) {
            const m = data.unit_code.match(/NSC-(\d+)/);
            if (m) next = parseInt(m[1], 10) + 1;
        }
        return `NSC-${String(next).padStart(3, "0")}`;
    };

    /* ── Publish / Save ── */
    const handlePublish = useCallback(async () => {
        if (!user?.id || !canPublish || publishing) return;

        /* ══════════ EDIT MODE ══════════ */
        if (isEditMode && editQuestionId) {
            setPublishing(true);
            try {
                const q = draft.questions[0];
                if (!q) throw new Error("No question to save");

                const { error } = await supabase
                    .from("quiz_questions")
                    .update({
                        question_text: q.question_text.trim(),
                        option_a: q.option_a.trim(),
                        option_b: q.option_b.trim(),
                        option_c: q.option_c.trim(),
                        option_d: q.option_d.trim(),
                        correct_answer: q.correct_answer,
                        explanation: q.explanation.trim(),
                        additional: q.additional.trim() || null,
                        difficulty: q.difficulty,
                        course_tag: q.course_tag,
                    })
                    .eq("id", editQuestionId)
                    .eq("created_by", user.id);

                if (error) throw error;

                toast.success("Question updated!");
                playSound("notification");
                navigate(-1);
            } catch (err: any) {
                console.error("[Contribute] edit save failed:", err);
                toast.error("Could not update", { description: err?.message });
            } finally {
                setPublishing(false);
            }
            return;
        }

        /* ══════════ CREATE MODES ══════════ */
        if (!mode) return;
        setPublishing(true);

        try {
            let quizId: string;

            /* 1. Resolve or create the quiz */
            if (mode === "existing") {
                if (!selectedQuizId) throw new Error("Pick a unit first");
                quizId = selectedQuizId;
            } else if (mode === "nsc") {
                const unitCode = await nextNscCode();

                const { data: quiz, error: quizErr } = await supabase
                    .from("quizzes")
                    .insert({
                        created_by: user.id,
                        title: draft.title.trim(),
                        description: draft.description.trim() || null,
                        course: "NSC",
                        block: "NSC Checklist",
                        unit: draft.unit.trim(),
                        unit_code: unitCode,
                        topic: draft.topic.trim() || null,
                        quiz_type: "mcq",
                        is_free: true,
                        is_active: true,
                        is_public: false,
                        image_url: draft.image_url || null,
                        accent_color: "blue",
                        question_count: draft.questions.length,
                    })
                    .select("id")
                    .single();

                if (quizErr || !quiz) throw quizErr || new Error("NSC quiz insert failed");
                quizId = quiz.id;
            } else {
                const { data: taken, error: takenErr } = await supabase
                    .from("quizzes")
                    .select("id")
                    .eq("unit_code", draft.unit_code.trim())
                    .maybeSingle();
                if (takenErr) throw takenErr;
                if (taken) {
                    throw new Error(
                        `Unit code "${draft.unit_code}" already exists. Please contribute to that unit instead.`
                    );
                }

                const { data: quiz, error: quizErr } = await supabase
                    .from("quizzes")
                    .insert({
                        created_by: user.id,
                        title: draft.title.trim(),
                        description: draft.description.trim() || null,
                        course: draft.course.trim() || null,
                        unit: draft.unit.trim(),
                        unit_code: draft.unit_code.trim(),
                        topic: draft.topic.trim() || null,
                        quiz_type: draft.quiz_type,
                        is_free: draft.is_free,
                        is_active: true,
                        is_public: true,
                        image_url: draft.image_url || null,
                        accent_color: draft.accent_color,
                        question_count: draft.questions.length,
                    })
                    .select("id")
                    .single();

                if (quizErr || !quiz) throw quizErr || new Error("Quiz insert failed");
                quizId = quiz.id;

                const { error: linkErr } = await supabase
                    .from("quiz_curricula")
                    .insert(
                        draft.curricula.map((c) => ({
                            quiz_id: quiz.id,
                            curriculum: c,
                        }))
                    );

                if (linkErr) {
                    await supabase.from("quizzes").delete().eq("id", quiz.id);
                    throw new Error(`Could not link quiz to curriculum: ${linkErr.message}`);
                }
            }

            /* 2. Insert questions */
            const rows = draft.questions.map((q, idx) => ({
                quiz_id: quizId,
                created_by: user.id,
                question_text: q.question_text.trim(),
                option_a: q.option_a.trim(),
                option_b: q.option_b.trim(),
                option_c: q.option_c.trim(),
                option_d: q.option_d.trim(),
                correct_answer: q.correct_answer,
                explanation: q.explanation.trim(),
                additional: q.additional.trim() || null,
                difficulty: q.difficulty,
                course_tag: q.course_tag || "KRCHN",
                question_order: idx + 1,
                is_free: mode === "nsc" ? true : draft.is_free,
            }));

            const { error: qErr } = await supabase
                .from("quiz_questions")
                .insert(rows);

            if (qErr) throw qErr;

            toast.success(
                mode === "nsc" ? "Added to NSC Checklist 🩺" : "Submitted! 🎉",
                {
                    description:
                        mode === "nsc"
                            ? `${rows.length} question${rows.length === 1 ? "" : "s"} added to the NSC checklist.`
                            : mode === "new"
                                ? `Your new unit "${draft.title}" is live with ${rows.length} questions.`
                                : `${rows.length} question${rows.length === 1 ? "" : "s"} added to ${draft.title || "the unit"}.`,
                }
            );
            playSound("notification");

            setDraft(emptyDraft());
            setMode(null);
            setSelectedQuizId(null);
            setStep("mode");
            navigate(home, { replace: true });
        } catch (err: any) {
            console.error("[Contribute] publish failed:", err);
            toast.error("Could not publish", { description: err?.message });
        } finally {
            setPublishing(false);
        }
    }, [
        user?.id,
        canPublish,
        publishing,
        mode,
        selectedQuizId,
        draft,
        navigate,
        home,
        isEditMode,
        editQuestionId,
    ]);

    /* ── Render ── */

    if (isEditMode && editLoadFailed) {
        return (
            <div className="h-[100dvh] w-full flex flex-col bg-slate-50 dark:bg-[#0d1117] overflow-hidden">
                <header className="shrink-0 flex items-center gap-3 px-4 h-14 bg-white dark:bg-[#0d1117] z-30 safe-top">
                    <button
                        onClick={() => navigate(-1)}
                        className="h-10 w-10 rounded-full flex items-center justify-center
                                   text-slate-700 dark:text-slate-200
                                   active:bg-slate-100 dark:active:bg-white/5 transition-colors"
                    >
                        <ChevronLeft className="h-5 w-5" strokeWidth={2.5} />
                    </button>
                    <h1 className="text-base font-bold text-slate-900 dark:text-white">
                        Edit question
                    </h1>
                </header>
                <main className="flex-1 flex items-center justify-center px-6">
                    <div className="text-center max-w-sm space-y-4">
                        <p className="text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
                            We couldn't load this question. It may have been deleted, or it doesn't belong to you.
                        </p>
                        <button
                            onClick={() => navigate(-1)}
                            className="h-11 px-6 rounded-xl bg-blue-600 text-white text-[13px] font-bold
                                       active:scale-[0.97] transition-transform"
                        >
                            Go back
                        </button>
                    </div>
                </main>
            </div>
        );
    }

    const showGate = !canPublish;

    const headerTitle = isEditMode
        ? "Edit question"
        : mode === "nsc"
            ? "Add to NSC Checklist"
            : "Contribute a quiz";
    const headerSubtitle = isEditMode
        ? `In ${editUnit ?? "this unit"}`
        : mode === "nsc"
            ? "Internal checklist · Never shown in MedraeQuizzes"
            : "Create a quiz unit · Earn coins when students engage";

    return (
        <div className="h-[100dvh] w-full flex flex-col bg-slate-50 dark:bg-[#0d1117] overflow-hidden">
            {/* Header — always rendered immediately, no skeleton */}
            <header
                className="shrink-0 flex items-center gap-3 px-4 h-14
                           bg-white dark:bg-[#0d1117]
                           z-30 safe-top"
            >
                <button
                    onClick={goBack}
                    aria-label="Go back"
                    className="h-10 w-10 -ml-1 rounded-full flex items-center justify-center
                               text-slate-700 dark:text-slate-200
                               active:bg-slate-100 dark:active:bg-white/5
                               transition-colors"
                    style={{ touchAction: "manipulation" }}
                >
                    <ChevronLeft className="h-5 w-5" strokeWidth={2.5} />
                </button>
                <div className="flex-1 min-w-0">
                    <h1 className="text-base font-bold leading-tight truncate text-slate-900 dark:text-white">
                        {headerTitle}
                    </h1>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate">
                        {headerSubtitle}
                    </p>
                </div>
            </header>

            {/* Body */}
            <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar overscroll-contain">
                <div className="w-full max-w-2xl mx-auto px-4 pt-5 pb-24 space-y-5">
                    {loading ? (
                        <BodySkeleton />
                    ) : showGate ? (
                        <Gate status={status} notes={enrollmentNotes} />
                    ) : (
                        <>
                            {!isEditMode && <StepIndicator current={step} />}

                            {!isEditMode && step === "mode" && (
                                <ModeStep mode={mode} onChange={setMode} />
                            )}
                            {!isEditMode && step === "meta" && mode === "existing" && (
                                <UnitPickerStep
                                    selectedQuizId={selectedQuizId}
                                    onSelect={setSelectedQuizId}
                                    onCommitted={() => {
                                        playSound("ui-tap");
                                        requestAnimationFrame(() => setStep("questions"));
                                    }}
                                />
                            )}

                            {!isEditMode && step === "meta" && (mode === "new" || mode === "nsc") && (
                                <QuizMetaStep draft={draft} onChange={updateDraft} mode={mode!} />
                            )}

                            {(isEditMode || step === "questions") && (
                                <QuestionsStep
                                    draft={draft}
                                    onChange={updateQuestions}
                                    disableAdd={isEditMode}
                                />
                            )}

                            {!isEditMode && step === "review" && (
                                <ReviewStep
                                    draft={draft}
                                    submitting={publishing}
                                    onSubmit={handlePublish}
                                    mode={mode}
                                    selectedQuizId={selectedQuizId}
                                />
                            )}

                            {/* EDIT MODE: Save changes button */}
                            {isEditMode && (
                                <div className="flex gap-3 pt-1">
                                    <button
                                        onClick={() => navigate(-1)}
                                        className="h-11 px-5 rounded-xl
                                                   bg-slate-100 dark:bg-white/[0.06]
                                                   text-slate-700 dark:text-slate-300
                                                   text-[13px] font-bold
                                                   active:scale-[0.97] transition-transform"
                                        style={{ touchAction: "manipulation" }}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        onClick={handlePublish}
                                        disabled={!isQuestionsValid || publishing}
                                        className="flex-1 h-11 rounded-xl bg-blue-600 text-white
                                                   text-[13px] font-bold
                                                   flex items-center justify-center gap-1.5
                                                   active:scale-[0.97] transition-transform
                                                   disabled:opacity-50"
                                        style={{ touchAction: "manipulation" }}
                                    >
                                        {publishing ? "Saving…" : "Save changes"}
                                    </button>
                                </div>
                            )}

                            {/* CREATE MODE: wizard navigation */}
                            {!isEditMode && step !== "review" && !(step === "meta" && mode === "existing" && selectedQuizId) && (
                                <div className="flex gap-3 pt-1">
                                    <button
                                        onClick={goBack}
                                        className="h-11 px-5 rounded-xl
                                                   bg-slate-100 dark:bg-white/[0.06]
                                                   text-slate-700 dark:text-slate-300
                                                   text-[13px] font-bold
                                                   active:scale-[0.97] transition-transform"
                                        style={{ touchAction: "manipulation" }}
                                    >
                                        Back
                                    </button>
                                    <button
                                        onClick={goNext}
                                        disabled={
                                            step === "mode"
                                                ? !isModeValid
                                                : step === "meta"
                                                    ? !isMetaValid
                                                    : !isQuestionsValid
                                        }
                                        className={`flex-1 h-11 rounded-xl text-white
                                                   text-[13px] font-bold
                                                   flex items-center justify-center gap-1.5
                                                   active:scale-[0.97] transition-transform
                                                   disabled:opacity-50
                                                   ${mode === "nsc" ? "bg-emerald-600" : "bg-blue-600"}`}
                                        style={{ touchAction: "manipulation" }}
                                    >
                                        Continue
                                        <ChevronRight className="w-4 h-4" />
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </main>
        </div>
    );
}