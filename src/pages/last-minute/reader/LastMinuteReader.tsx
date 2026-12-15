// src/pages/last-minute/reader/LastMinuteReader.tsx
//
// The reader page — orchestrator. All fetching is in the hooks, all
// UI is in the components. Preserves every bit of behaviour from
// the original LastMinuteReader.tsx.

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowUp, AlertCircle, BookOpen, Loader2 } from "lucide-react";
import { useUser } from "@supabase/auth-helpers-react";
import { useHomeRoute } from "@/hooks/useHomeRoute";
import { playSound } from "@/lib/soundManager";
import { supabase } from "@/lib/supabaseClient";

import { useReaderBootstrap } from "./useReaderBootstrap";
import { useReaderBatch } from "./useReaderBatch";
import { useReaderEngagement } from "./useReaderEngagement";
import { useReaderComments } from "./useReaderComments";
import { ReaderHeader } from "./components/ReaderHeader";
import { ReaderQuestion } from "./components/ReaderQuestion";
import { ReaderAside } from "./components/ReaderAside";
import { ReaderRetakeScreen } from "./components/ReaderRetakeScreen";
import { ReaderModals } from "./components/ReaderModals";
import { writeAttemptCache, writeResultCache, clearReaderCache } from "./readerCache";

export default function LastMinuteReader() {
    const { slug } = useParams<{ slug: string }>();
    const navigate = useNavigate();
    const home = useHomeRoute();
    const user = useUser();

    // ── Bootstrap ─────────────────────────────────────────
    const boot = useReaderBootstrap(slug, user?.id);

    // ── Local state that isn't in the bootstrap hook ──────
    const [idx, setIdx] = useState(0);
    const [submitting, setSubmitting] = useState<string | null>(null);
    const [explanationFor, setExplanationFor] = useState<string | null>(null);
    const [reflectionFor, setReflectionFor] = useState<string | null>(null);
    const [pendingReflection, setPendingReflection] = useState<Record<string, boolean>>({});
    const [selectedReason, setSelectedReason] = useState<Record<string, string | null>>({});
    const [showFinishGate, setShowFinishGate] = useState(false);
    const [showResult, setShowResult] = useState(false);
    const [showPast, setShowPast] = useState(false);
    const [showReview, setShowReview] = useState(false);
    const [finalizing, setFinalizing] = useState(false);
    const [missingIdxs, setMissingIdxs] = useState<number[]>([]);
    const [retaking, setRetaking] = useState(false);
    const [showQComments, setShowQComments] = useState(false);
    const [showScrollTop, setShowScrollTop] = useState(false);
    const [creatorProfileOpen, setCreatorProfileOpen] = useState(false);

    const scrollRef = useRef<HTMLDivElement | null>(null);
    const topRef = useRef<HTMLDivElement | null>(null);
    const stripRef = useRef<HTMLDivElement | null>(null);

    const isMuted = useMemo(
        () => typeof window !== "undefined" && localStorage.getItem("quizMuted") === "true",
        []
    );

    // Sync targetIdx → idx when bootstrap completes
    useEffect(() => {
        if (!boot.loading) setIdx(boot.targetIdx);
    }, [boot.loading, boot.targetIdx]);

    // ── Batch hook ────────────────────────────────────────
    const batchHook = useReaderBatch({
        paperId: boot.paperId,
        idx,
        batchStart: boot.batchStart,
        answers: boot.answers,
        reveals: boot.reveals,
        setBatch: (q) => boot.setState({ batch: q }),
        setBatchStart: (n) => boot.setState({ batchStart: n }),
        setReveals: (fn) => boot.setState({ reveals: fn(boot.reveals) }),
    });

    const current = boot.batch[idx - boot.batchStart];
    const answered = current ? boot.answers[current.id] : undefined;
    const reveal = current ? boot.reveals[current.id] : undefined;

    // ── Engagement + comments hooks ───────────────────────
    const engagement = useReaderEngagement(current?.id);
    const comments = useReaderComments(current?.id, boot.paperId, showQComments, user?.id);

    // ── Scroll affordance ─────────────────────────────────
    useEffect(() => {
        const el = scrollRef.current;
        if (!el) return;
        const onScroll = () => setShowScrollTop(el.scrollTop > 400);
        el.addEventListener("scroll", onScroll, { passive: true });
        return () => el.removeEventListener("scroll", onScroll);
    }, []);

    // ── Question transition — scroll to top + strip chip ──
    useEffect(() => {
        if (boot.loading || !current) return;
        requestAnimationFrame(() => {
            topRef.current?.scrollIntoView({ behavior: "auto", block: "start" });
            const strip = stripRef.current;
            if (strip) {
                const chip = strip.querySelector<HTMLElement>(`[data-idx="${idx}"]`);
                chip?.scrollIntoView({ behavior: "auto", inline: "center", block: "nearest" });
            }
        });
        setShowQComments(false);
        comments.setQCommentBody("");
        comments.setQReplyTo(null);
    }, [idx, boot.loading, current, comments]);

    // ── Persist progress ──────────────────────────────────
    const persistProgress = useCallback(
        async (nextAnswers: Record<string, string>, nextReveals: Record<string, any>) => {
            if (!boot.paperId || !user?.id) return;
            const correct = Object.values(nextReveals).filter((r: any) => r.is_correct).length;
            await supabase.rpc("lm_save_attempt_progress", {
                p_paper_id: boot.paperId,
                p_answers: nextAnswers,
                p_total: boot.total,
                p_correct: correct,
            });
            // Update the attempt cache so a reload shows the right resume point
            writeAttemptCache(user.id, boot.paperId, {
                answers_json: nextAnswers,
                completed_at: null,
            });
        }, [boot.paperId, boot.total, user?.id]
    );

    // ── Submit an answer ──────────────────────────────────
    const submitAnswer = useCallback((letter: "A" | "B" | "C" | "D") => {
        if (!current) return;
        batchHook.submit(
            current,
            boot.answers,
            boot.reveals,
            (fn) => boot.setState({ answers: fn(boot.answers) }),
            (fn) => boot.setState({ reveals: fn(boot.reveals) }),
            setExplanationFor,
            setPendingReflection,
            (msg) => boot.setState({ err: msg }),
            setSubmitting,
            isMuted,
            persistProgress,
            playSound,
            letter
        );
    }, [current, boot, batchHook, isMuted, persistProgress]);

    // ── Finish flow ───────────────────────────────────────
    const handleFinishClick = useCallback(() => {
        if (boot.loading) {
            alert("Still loading — wait one second and try again.");
            return;
        }
        if (boot.err) {
            alert(`Cannot finish: ${boot.err}`);
            return;
        }
        const n = boot.total || Object.keys(boot.answers).length;
        if (n === 0) {
            alert("No questions loaded. Reload the page.");
            return;
        }

        const missing: number[] = [];
        if (boot.orderedIds.length > 0) {
            boot.orderedIds.forEach((qid, i) => {
                if (!boot.answers[qid]) missing.push(i);
            });
        } else {
            const missingCount = Math.max(0, boot.total - Object.keys(boot.answers).length);
            if (missingCount > 0) {
                boot.batch.forEach((q) => {
                    const globalIdx = q.question_order - 1;
                    if (!boot.answers[q.id] && globalIdx >= 0 && globalIdx < boot.total) {
                        missing.push(globalIdx);
                    }
                });
                while (missing.length < missingCount) missing.push(-1);
            }
        }

        if (missing.length > 0) {
            setMissingIdxs(missing);
            setShowFinishGate(true);
        } else {
            finalizeAndShow();
        }
    }, [boot]);

    const finalizeAndShow = async () => {
        if (!boot.paperId || finalizing) return;
        setFinalizing(true);
        try {
            const { error } = await supabase.rpc("lm_finalize_result", { p_paper_id: boot.paperId });
            if (error) throw error;
            boot.setState({ hasCompletedResult: true });
            setShowFinishGate(false);
            setShowResult(true);
            if (navigator.vibrate) navigator.vibrate([40, 30, 40]);
        } catch (e: any) {
            boot.setState({ err: e?.message || "Could not save result" });
        } finally {
            setFinalizing(false);
        }
    };

    const jumpToIdx = (i: number) => {
        setIdx(i);
        setShowFinishGate(false);
        requestAnimationFrame(() => {
            topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
    };

    const handleReviewMistakes = (_wrongIndices: number[]) => {
        setShowResult(false);
        setTimeout(() => setShowReview(true), 350);
    };

    const handleRetake = async () => {
        if (!boot.paperId || retaking || !user?.id) return;
        setRetaking(true);
        playSound("tap");
        if (navigator.vibrate) navigator.vibrate(30);
        try {
            const { error } = await supabase.rpc("lm_reset_attempt", { p_paper_id: boot.paperId });
            if (error) throw error;
            clearReaderCache(user.id, boot.paperId);
            window.location.reload();
        } catch (e: any) {
            boot.setState({ err: e?.message || "Could not reset attempt" });
            setRetaking(false);
        }
    };

    const handleRestart = () => window.location.reload();

    const shareQuestion = async () => {
        if (!current || !boot.paperId) return;
        const url = `${window.location.origin}/last-minute/${slug}#q${current.question_order}`;
        try {
            if (navigator.share) await navigator.share({ title: boot.paperTitle, url });
            else await navigator.clipboard.writeText(url);
            await supabase.rpc("lm_record_question_share", { p_question_id: current.id });
            engagement.setQShares((p) => ({ ...p, [current.id]: (p[current.id] ?? 0) + 1 }));
        } catch { /* cancelled */ }
    };

    // ── Derived ───────────────────────────────────────────
    const answeredCount = Object.keys(boot.answers).length;
    const answeredIdList = useMemo(() => Object.keys(boot.answers), [boot.answers]);
    const dayLeft = boot.expiresAt
        ? Math.max(0, Math.ceil((new Date(boot.expiresAt).getTime() - Date.now()) / 86400000))
        : 0;
    const progressPct = useMemo(
        () => (boot.total ? Math.min(100, ((idx + 1) / boot.total) * 100) : 0),
        [idx, boot.total]
    );
    const topLevelComments = comments.qCommentsList.filter((c) => !c.parent_id);
    const repliesFor = (id: string) => comments.qCommentsList.filter((c) => c.parent_id === id);

    // ── Retake screen ─────────────────────────────────────
    if (boot.attemptCompleted) {
        return (
            <ReaderRetakeScreen
                paperTitle={boot.paperTitle}
                creatorName={boot.creatorName}
                completedSummary={boot.completedSummary}
                retaking={retaking}
                onBack={() => { playSound("tap"); navigate(-1); }}
                onRetake={handleRetake}
                onBackToDashboard={() => navigate(home, { replace: true })}
                showResult={showResult}
                setShowResult={setShowResult}
                showReview={showReview}
                setShowReview={setShowReview}
                paperId={boot.paperId}
                slug={slug}
                onReviewMistakes={handleReviewMistakes}
                onRestart={handleRestart}
            />
        );
    }

    // ── Normal reader ─────────────────────────────────────
    return (
        <div className="fixed inset-0 flex flex-col bg-background">
            <ReaderHeader
                paperTitle={boot.paperTitle}
                creatorName={boot.creatorName}
                creatorAvatar={boot.creatorAvatar}
                creatorRole={boot.creatorRole}
                creatorUserId={boot.creatorUserId}
                onOpenCreator={() => {
                    playSound("tap");
                    if (navigator.vibrate) navigator.vibrate(15);
                    setCreatorProfileOpen(true);
                }}
                onBack={() => { playSound("tap"); navigate(-1); }}
                onOpenPast={() => { playSound("tap"); setShowPast(true); }}
                idx={idx}
                total={boot.total}
                answeredCount={answeredCount}
                dayLeft={dayLeft}
                batch={boot.batch}
                batchStart={boot.batchStart}
                answers={boot.answers}
                reveals={boot.reveals}
                onSelectIdx={setIdx}
                onFinish={handleFinishClick}
                progressPct={progressPct}
                stripRef={stripRef}
            />

            <main ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                <div ref={topRef} className="w-full px-2 md:px-3 lg:px-6 py-3 md:py-5 pb-32">
                    {boot.loading ? (
                        <div className="max-w-6xl mx-auto space-y-3">
                            <div className="h-32 bg-muted/50 rounded-xl animate-pulse" />
                            <div className="h-14 bg-muted/50 rounded-xl animate-pulse" />
                            <div className="h-14 bg-muted/50 rounded-xl animate-pulse" />
                        </div>
                    ) : boot.err ? (
                        <div className="max-w-6xl mx-auto rounded-2xl bg-rose-500/5 p-6 text-center">
                            <AlertCircle className="h-8 w-8 text-rose-500 mx-auto mb-3" />
                            <p className="text-sm text-rose-600 dark:text-rose-400 font-medium">{boot.err}</p>
                            <button
                                onClick={() => navigate(`/last-minute/${slug}`, { replace: true })}
                                className="mt-4 h-10 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold active:scale-95 transition-all"
                            >
                                Back to paper
                            </button>
                        </div>
                    ) : !current ? (
                        <div className="max-w-6xl mx-auto rounded-2xl bg-muted/40 p-10 text-center">
                            <BookOpen className="h-8 w-8 text-muted-foreground/50 mx-auto mb-3" />
                            <p className="text-sm text-muted-foreground">No more questions.</p>
                        </div>
                    ) : (
                        <div className="max-w-6xl mx-auto">
                            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_400px] gap-4 lg:gap-6 items-start">
                                <ReaderQuestion
                                    idx={idx}
                                    total={boot.total}
                                    current={current}
                                    answered={answered}
                                    reveal={reveal}
                                    submitting={!!submitting}
                                    isMuted={isMuted}
                                    loadingBatch={batchHook.loadingBatch}
                                    hasCompletedResult={boot.hasCompletedResult}
                                    onSubmit={submitAnswer}
                                    onPrev={() => setIdx((i) => Math.max(0, i - 1))}
                                    onNext={() => setIdx((i) => Math.min(boot.total - 1, i + 1))}
                                    onFinish={handleFinishClick}
                                    onOpenReview={() => setShowReview(true)}
                                />
                                <ReaderAside
                                    current={current}
                                    reveal={reveal}
                                    explanationFor={explanationFor}
                                    setExplanationFor={setExplanationFor}
                                    reflectionFor={reflectionFor}
                                    setReflectionFor={setReflectionFor}
                                    pendingReflection={pendingReflection}
                                    setPendingReflection={setPendingReflection}
                                    selectedReason={selectedReason}
                                    setSelectedReason={setSelectedReason}
                                    qLiked={engagement.qLiked}
                                    qLikes={engagement.qLikes}
                                    qComments={{ ...engagement.qComments, ...comments.commentCounts }}
                                    qShares={engagement.qShares}
                                    showQComments={showQComments}
                                    setShowQComments={setShowQComments}
                                    qCommentsList={comments.qCommentsList}
                                    qCommentsLoading={comments.qCommentsLoading}
                                    qCommentBody={comments.qCommentBody}
                                    setQCommentBody={comments.setQCommentBody}
                                    qCommentSending={comments.qCommentSending}
                                    qReplyTo={comments.qReplyTo}
                                    setQReplyTo={comments.setQReplyTo}
                                    topLevelComments={topLevelComments}
                                    repliesFor={repliesFor}
                                    userId={user?.id}
                                    onSubmitComment={comments.submit}
                                    onDeleteComment={comments.deleteComment}
                                    onToggleLike={() => engagement.toggleQuestionLike(current.id)}
                                    onShare={shareQuestion}
                                    answered={answered}
                                />
                            </div>
                        </div>
                    )}
                </div>
            </main>

            {showScrollTop && (
                <button
                    onClick={() => scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" })}
                    aria-label="Scroll to top"
                    className="fixed bottom-24 right-4 z-40 h-10 w-10 rounded-full bg-foreground text-background hover:scale-110 active:scale-95 transition-transform"
                >
                    <ArrowUp className="h-4 w-4 mx-auto" />
                </button>
            )}

            <ReaderModals
                showFinishGate={showFinishGate}
                missingIdxs={missingIdxs}
                total={boot.total}
                finalizing={finalizing}
                onJump={jumpToIdx}
                onFinishAnyway={finalizeAndShow}
                setShowFinishGate={setShowFinishGate}
                showResult={showResult}
                paperId={boot.paperId}
                slug={slug}
                setShowResult={setShowResult}
                onReviewMistakes={handleReviewMistakes}
                onRestart={handleRestart}
                showPast={showPast}
                setShowPast={setShowPast}
                showReview={showReview}
                setShowReview={setShowReview}
                answeredIdList={answeredIdList}
                creatorProfileOpen={creatorProfileOpen}
                creatorUserId={boot.creatorUserId}
                setCreatorProfileOpen={setCreatorProfileOpen}
            />
        </div>
    );
}