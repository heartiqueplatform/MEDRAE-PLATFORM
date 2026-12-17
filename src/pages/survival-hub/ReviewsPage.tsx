import React, { useEffect, useState, useRef, useMemo, useCallback } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { cachedSurvivalService } from "../../lib/services/survivalService";
import { useAuth } from "@/context/AuthProvider";
import { ReviewCard } from "../../components/survival-hub/ReviewCard";
import { ReviewCardSkeleton } from "../../components/survival-hub/ReviewCardSkeleton";
import {
    ChevronLeft,
    Star,
    Send,
    Loader2,
    MessageSquare,
} from "lucide-react";
import { toast } from "sonner";
import { playSound } from "@/lib/soundManager";
import { haptic } from "@/lib/haptics";

function tap(type: "light" | "success" | "warning" = "light") {
    try {
        playSound("ui-tap");
    } catch {
        /* ignore */
    }
    if (type === "success") haptic([15, 30, 15]);
    else if (type === "warning") haptic(40);
    else haptic(12);
}

type Review = {
    id: string;
    user_id?: string | null;
    target_id?: string | null;
    rating?: number | null;
    comment?: string | null;
    reviewer?: {
        name?: string | null;
        avatar_url?: string | null;
        institution?: string | null;
    } | null;
    [key: string]: unknown;
};

const cardVariant = {
    hidden: { opacity: 0, y: 6 },
    show: { opacity: 1, y: 0, transition: { duration: 0.18, ease: [0.32, 0.72, 0, 1] } },
} as const;

const ReviewsPage = () => {
    const { targetId } = useParams();
    const [searchParams] = useSearchParams();
    const targetType = searchParams.get("type") || "housing";
    const navigate = useNavigate();
    const { user } = useAuth();

    const [reviews, setReviews] = useState<Review[] | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [rating, setRating] = useState(5);
    const [comment, setComment] = useState("");

    const mountedRef = useRef(true);
    const reqIdRef = useRef(0);

    const fetchReviews = useCallback(async () => {
        if (!targetId) {
            setReviews([]);
            return;
        }
        const reqId = ++reqIdRef.current;
        try {
            const data = await cachedSurvivalService.getReviews(targetId);
            if (!mountedRef.current || reqId !== reqIdRef.current) return;
            setReviews((data || []) as Review[]);
        } catch (err) {
            console.error("Failed to load reviews:", err);
            if (!mountedRef.current || reqId !== reqIdRef.current) return;
            setReviews((prev) => prev ?? []);
        }
    }, [targetId]);

    useEffect(() => {
        mountedRef.current = true;
        fetchReviews();
        return () => {
            mountedRef.current = false;
        };
    }, [fetchReviews]);

    const handleBack = useCallback(() => {
        tap();
        navigate(-1);
    }, [navigate]);

    const handleUpdated = useCallback(() => {
        // Cache was invalidated by the service (updateReview/deleteReview) — refetch.
        fetchReviews();
    }, [fetchReviews]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!comment.trim() || submitting || !targetId) return;

        if (!user) {
            toast.error("Sign in to review");
            return;
        }

        tap("success");
        setSubmitting(true);
        try {
            await cachedSurvivalService.addReview({
                user_id: user.id,
                target_id: targetId,
                target_type: targetType,
                rating,
                comment,
            });

            setComment("");
            setRating(5);
            await fetchReviews();
            toast.success("Review posted");
        } catch (err: any) {
            console.error("Review error:", err);
            toast.error(err?.message || "Failed to post review");
        } finally {
            if (mountedRef.current) setSubmitting(false);
        }
    };

    const showSkeleton = reviews === null;
    const reviewList = useMemo(() => reviews ?? [], [reviews]);
    const reviewCount = reviewList.length;

    return (
        <div className="h-full w-full flex flex-col bg-slate-50 dark:bg-[#0d1117]">
            {/* ── Header ──────────────────────────────────────── */}
            <header className="shrink-0 flex items-center gap-2 px-2 h-14
                               bg-white dark:bg-[#0d1117]
                               border-0
                               z-30 safe-top">
                <button
                    onClick={handleBack}
                    aria-label="Go back"
                    className="h-10 w-10 rounded-full flex items-center justify-center
                               text-slate-700 dark:text-slate-200
                               active:bg-slate-100 dark:active:bg-white/5
                               transition-colors"
                    style={{ touchAction: "manipulation" }}
                >
                    <ChevronLeft className="h-5 w-5" strokeWidth={2.5} />
                </button>
                <div className="flex-1 min-w-0">
                    <h1 className="text-base font-bold leading-tight truncate
                                   text-slate-900 dark:text-white capitalize">
                        {targetType} reviews
                    </h1>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate tabular-nums">
                        {showSkeleton
                            ? "Loading…"
                            : `${reviewCount} review${reviewCount === 1 ? "" : "s"}`}
                    </p>
                </div>
            </header>

            {/* ── Body ────────────────────────────────────────── */}
            <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
                <div className="w-full max-w-xl mx-auto px-4 py-4 pb-24 space-y-3 safe-bottom">
                    {/* Compose card */}
                    <section className="rounded-2xl bg-white dark:bg-[#161b22] p-4 space-y-3
                                        shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none">
                        <div>
                            <p className="text-[10px] font-bold uppercase tracking-wider
                                          text-blue-600 dark:text-blue-400 leading-none mb-1">
                                Write a review
                            </p>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                                Rate your experience
                            </h3>
                        </div>

                        {/* Stars */}
                        <div className="flex items-center gap-1.5">
                            {[1, 2, 3, 4, 5].map((star) => {
                                const active = star <= rating;
                                return (
                                    <button
                                        key={star}
                                        onClick={() => {
                                            tap();
                                            setRating(star);
                                        }}
                                        aria-label={`Rate ${star} star${star > 1 ? "s" : ""}`}
                                        className="h-10 w-10 rounded-lg
                                                   flex items-center justify-center
                                                   active:scale-[0.92] transition-transform"
                                        style={{ touchAction: "manipulation" }}
                                    >
                                        <Star
                                            className={`h-6 w-6 ${active
                                                ? "fill-amber-400 text-amber-400"
                                                : "text-slate-300 dark:text-white/[0.15]"
                                                }`}
                                            strokeWidth={1.75}
                                        />
                                    </button>
                                );
                            })}
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-2">
                            <textarea
                                required
                                placeholder="Share your thoughts with other students…"
                                rows={3}
                                value={comment}
                                onChange={(e) => setComment(e.target.value)}
                                className="w-full rounded-xl border-0 outline-none resize-none
                                           bg-slate-50 dark:bg-[#0d1117]
                                           px-3.5 py-2.5 text-sm
                                           text-slate-900 dark:text-white
                                           placeholder:text-slate-400 dark:placeholder:text-slate-500
                                           focus:ring-2 focus:ring-blue-500/40
                                           transition-shadow"
                                style={{ touchAction: "manipulation" }}
                            />

                            <button
                                type="submit"
                                disabled={submitting || !comment.trim()}
                                className={`w-full h-11 rounded-xl
                                            text-sm font-bold
                                            flex items-center justify-center gap-2
                                            transition-transform
                                            ${submitting || !comment.trim()
                                        ? "bg-slate-200 dark:bg-white/[0.08] text-slate-400 dark:text-slate-500 cursor-not-allowed"
                                        : "bg-blue-600 text-white active:scale-[0.97]"
                                    }`}
                                style={{ touchAction: "manipulation" }}
                            >
                                {submitting ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        Posting…
                                    </>
                                ) : (
                                    <>
                                        <Send className="h-4 w-4" />
                                        Post review
                                    </>
                                )}
                            </button>
                        </form>
                    </section>

                    {/* Reviews list header */}
                    <div className="flex items-center justify-between px-1 pt-1">
                        <p className="text-[10px] font-bold uppercase tracking-wider
                                      text-slate-500 dark:text-slate-400">
                            Recent feedback
                        </p>
                        {!showSkeleton && (
                            <span className="text-[10px] font-bold uppercase tracking-wider
                                             bg-slate-100 dark:bg-white/[0.06]
                                             text-slate-500 dark:text-slate-400
                                             px-1.5 py-0.5 rounded-full tabular-nums">
                                {reviewCount}
                            </span>
                        )}
                    </div>

                    {/* Reviews */}
                    {showSkeleton ? (
                        <div className="space-y-2">
                            {[1, 2, 3].map((i) => (
                                <ReviewCardSkeleton key={i} />
                            ))}
                        </div>
                    ) : reviewCount > 0 ? (
                        <motion.div
                            initial="hidden"
                            animate="show"
                            variants={{
                                hidden: {},
                                show: { transition: { staggerChildren: 0.03 } },
                            }}
                            className="space-y-2"
                        >
                            {reviewList.map((r) => (
                                <motion.div key={r.id} variants={cardVariant}>
                                    <ReviewCard review={r} onUpdate={handleUpdated} />
                                </motion.div>
                            ))}
                        </motion.div>
                    ) : (
                        <div className="rounded-2xl bg-white dark:bg-[#161b22] p-8 text-center space-y-3">
                            <div className="h-14 w-14 rounded-full
                                            bg-slate-100 dark:bg-white/[0.06]
                                            flex items-center justify-center mx-auto">
                                <MessageSquare className="h-6 w-6 text-slate-400 dark:text-slate-500" />
                            </div>
                            <div>
                                <p className="text-sm font-bold text-slate-900 dark:text-white">
                                    No reviews yet
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 max-w-[220px] mx-auto leading-snug">
                                    Be the first to share your experience.
                                </p>
                            </div>
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
};

export default ReviewsPage;