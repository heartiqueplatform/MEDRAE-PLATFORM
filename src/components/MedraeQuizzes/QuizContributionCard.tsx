// src/components/MedraeQuizzes/QuizContributionCard.tsx

import { useEffect, useState, useRef, useCallback, memo } from "react";
import { useNavigate } from "react-router-dom";
import { motion, useInView } from "framer-motion";
import {
    Sparkles,
    PlusCircle,
    Trophy,
    Star,
    Bookmark,
    Share2,
    Flame,
    ChevronRight,
    Loader2,
    Play,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/context/AuthProvider";
import { playSound } from "@/lib/soundManager";
import RevenueLottie from "@/components/lottie/RevenueLottie";

/* ------------------------------------------------------------------ */
/*  Coin rewards                                                      */
/* ------------------------------------------------------------------ */
const REWARDS = [
    { label: "Someone starts your quiz", icon: Play, coins: 3 },
    { label: "Someone rates your quiz", icon: Star, coins: 4 },
    { label: "Someone bookmarks your quiz", icon: Bookmark, coins: 3 },
    { label: "Someone shares your quiz", icon: Share2, coins: 6 },
    { label: "Someone votes difficulty", icon: Flame, coins: 1 },
] as const;

interface Props {
    compact?: boolean;
}

interface OwnQuizSummary {
    total_quizzes: number;
    total_questions: number;
    total_earned: number;
    has_50_question_quiz: boolean;
}

// ── cache config ──
const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_PREFIX = "quiz_contribution_summary_v1_";
const MAX_QUIZZES_PER_USER = 500;

// Module-level in-flight dedupe keyed by userId.
const inFlightSummaries = new Map<string, Promise<OwnQuizSummary | null>>();

interface CacheEnvelope {
    data: OwnQuizSummary;
    ts: number;
}

function readCache(userId: string): { data: OwnQuizSummary; fresh: boolean } | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(CACHE_PREFIX + userId);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as CacheEnvelope;
        if (!parsed || !parsed.data) return null;
        return {
            data: parsed.data,
            fresh: Date.now() - parsed.ts < CACHE_TTL_MS,
        };
    } catch {
        return null;
    }
}

function writeCache(userId: string, data: OwnQuizSummary) {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(
            CACHE_PREFIX + userId,
            JSON.stringify({ data, ts: Date.now() })
        );
    } catch {
        /* quota — ignore */
    }
}

function isOffline(): boolean {
    return typeof navigator !== "undefined" && navigator.onLine === false;
}

async function fetchSummary(userId: string): Promise<OwnQuizSummary | null> {
    // 1) Quizzes by this user
    const { data: quizzes, error: qErr } = await supabase
        .from("quizzes")
        .select("id, question_count")
        .eq("created_by", userId)
        .limit(MAX_QUIZZES_PER_USER);

    if (qErr) throw qErr;

    if (!quizzes || quizzes.length === 0) {
        return {
            total_quizzes: 0,
            total_questions: 0,
            total_earned: 0,
            has_50_question_quiz: false,
        };
    }

    // 2) Coin ledger — server-side SUM, 1 row instead of N.
    //    If your PostgREST doesn't support aggregate selects, swap this for:
    //      .select("coins").eq("user_id", userId).like("action", "quiz_%").gt("coins", 0)
    //    and sum in JS. Cache still applies either way.
    const { data: ledger, error: lErr } = await supabase
        .from("medrae_stu_coin_ledger")
        .select("coins.sum()")
        .eq("user_id", userId)
        .like("action", "quiz_%")
        .gt("coins", 0);

    if (lErr) throw lErr;

    const earned =
        ledger && ledger.length > 0
            ? Number((ledger[0] as any).sum ?? 0) || 0
            : 0;

    const totalQuestions = quizzes.reduce(
        (sum, q) => sum + (Number(q.question_count) || 0),
        0
    );

    return {
        total_quizzes: quizzes.length,
        total_questions: totalQuestions,
        total_earned: earned,
        has_50_question_quiz: quizzes.some(
            (q) => (Number(q.question_count) || 0) >= 50
        ),
    };
}

export const QuizContributionCard = memo(function QuizContributionCard({
    compact = false,
}: Props) {
    const { user, initialized } = useAuth();
    const userId = user?.id ?? null;
    const navigate = useNavigate();

    const [summary, setSummary] = useState<OwnQuizSummary | null>(null);
    const [loading, setLoading] = useState(false);

    const isMounted = useRef(true);
    useEffect(() => {
        isMounted.current = true;
        return () => {
            isMounted.current = false;
        };
    }, []);

    // Lazy-mount the Lottie when the card scrolls into view
    const bannerRef = useRef<HTMLDivElement>(null);
    const bannerInView = useInView(bannerRef, { once: true, margin: "120px" });

    /* ── Load summary: cache-first, then background refresh if stale ── */
    useEffect(() => {
        if (!initialized) return; // wait for AuthProvider

        if (!userId) {
            setSummary(null);
            setLoading(false);
            return;
        }

        // 1) Cache-first paint
        const cached = readCache(userId);
        if (cached) {
            setSummary(cached.data);
            if (cached.fresh) {
                setLoading(false);
                return; // fresh cache → zero network
            }
        }

        // 2) Offline → keep cache (already set above), never network
        if (isOffline()) {
            setLoading(false);
            return;
        }

        // 3) Background refresh (deduped across instances)
        setLoading(true);

        const existing = inFlightSummaries.get(userId);
        const promise = existing ?? fetchSummary(userId);
        if (!existing) inFlightSummaries.set(userId, promise);

        promise
            .then((next) => {
                if (!isMounted.current) return;
                if (next) {
                    setSummary(next);
                    writeCache(userId, next);
                }
            })
            .catch((err) => {
                console.warn("[QuizContributionCard] load failed:", err);
                // Keep whatever cache we already displayed — do not clear.
            })
            .finally(() => {
                if (existing === undefined) inFlightSummaries.delete(userId);
                if (isMounted.current) setLoading(false);
            });
    }, [userId, initialized]);

    const hasAnyQuiz = (summary?.total_quizzes ?? 0) > 0;

    const handleCTA = useCallback(() => {
        try {
            playSound("ui-tap");
        } catch {
            /* audio blocked — ignore */
        }
        try {
            if (typeof navigator !== "undefined" && navigator.vibrate) {
                navigator.vibrate(15);
            }
        } catch {
            /* vibrate unavailable — ignore */
        }
        navigate(hasAnyQuiz ? "/wallet/learn" : "/contribute");
    }, [hasAnyQuiz, navigate]);

    return (
        <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="group relative overflow-hidden rounded-2xl
                       bg-white dark:bg-[#161b22]
                       shadow-sm
                       text-gray-900 dark:text-white
                       h-full min-h-[28rem] flex flex-col"
        >
            {/* ══ BANNER ══ */}
            <div
                ref={bannerRef}
                className="relative h-60 sm:h-64 w-full overflow-hidden shrink-0
                           bg-gradient-to-br from-purple-600 via-fuchsia-600 to-indigo-700"
            >
                <div className="absolute inset-0">
                    {bannerInView && <RevenueLottie />}
                </div>

                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent pointer-events-none" />

                <div className="absolute top-3 right-3">
                    <div className="flex items-center gap-1 text-[10px] font-bold
                                    px-2 py-1 rounded-lg
                                    bg-white/90 dark:bg-[#0d1117]/90
                                    backdrop-blur-md
                                    text-purple-700 dark:text-purple-400">
                        <Sparkles className="w-3 h-3" /> EARN
                    </div>
                </div>

                <div className="absolute bottom-3 left-3 right-3 min-w-0">
                    <p className="text-[9px] font-bold uppercase tracking-widest text-white/80">
                        Creator Program
                    </p>
                    <p className="text-sm font-bold text-white leading-tight truncate">
                        {hasAnyQuiz
                            ? "Your quizzes are earning"
                            : "Share questions. Earn MedraeCoins."}
                    </p>
                </div>
            </div>

            {/* ══ CONTENT ══ */}
            <div className="relative flex-1 p-4 flex flex-col gap-3 min-h-0">
                <div className="flex items-start gap-2.5">
                    <div className="h-8 w-8 rounded-full bg-purple-100 dark:bg-purple-500/15
                                    flex items-center justify-center shrink-0">
                        <Sparkles className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                        <h3 className="text-[14px] font-bold leading-tight">
                            {hasAnyQuiz ? "Earn from your quizzes" : "Create quizzes. Earn coins."}
                        </h3>
                        <p className="text-[11.5px] text-gray-500 dark:text-gray-400 leading-snug mt-0.5 line-clamp-2">
                            {hasAnyQuiz
                                ? "Every start, rate, bookmark, and share pays you coins automatically."
                                : "Add a quiz unit with 50+ questions and start earning when others engage."}
                        </p>
                    </div>
                </div>

                {hasAnyQuiz && (
                    <div className="grid grid-cols-3 gap-2">
                        <StatChip label="Quizzes" value={summary?.total_quizzes ?? 0} loading={loading} />
                        <StatChip label="Questions" value={summary?.total_questions ?? 0} loading={loading} />
                        <StatChip label="Earned" value={summary?.total_earned ?? 0} loading={loading} accent />
                    </div>
                )}

                {!compact && (
                    <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                        {REWARDS.map((r) => (
                            <div
                                key={r.label}
                                className="shrink-0 flex items-center gap-1.5 rounded-full
                                           bg-purple-50 dark:bg-purple-500/10
                                           text-purple-700 dark:text-purple-300
                                           px-2.5 py-1
                                           text-[10px] font-bold whitespace-nowrap"
                            >
                                <r.icon className="w-3 h-3" />
                                +{r.coins}
                            </div>
                        ))}
                    </div>
                )}

                {summary && !summary.has_50_question_quiz && (
                    <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10
                                    px-3 py-2 flex items-center gap-2
                                    border border-amber-200/60 dark:border-amber-500/20">
                        <Trophy className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        <p className="text-[10.5px] leading-snug text-amber-800 dark:text-amber-300">
                            Bonus: <strong className="font-bold">+100 coins</strong> when a quiz hits 50 questions
                        </p>
                    </div>
                )}

                <button
                    onClick={handleCTA}
                    className="mt-auto w-full h-11 rounded-2xl
                               bg-gradient-to-r from-purple-600 to-fuchsia-600
                               hover:from-purple-700 hover:to-fuchsia-700
                               text-white text-[13px] font-bold
                               flex items-center justify-center gap-1.5
                               active:scale-[0.97] transition-transform
                               shadow-lg shadow-purple-500/20"
                    style={{ touchAction: "manipulation" }}
                >
                    {hasAnyQuiz ? (
                        <>
                            <span>See how coins work</span>
                            <ChevronRight className="w-4 h-4" />
                        </>
                    ) : (
                        <>
                            <PlusCircle className="w-4 h-4" />
                            <span>Start earning as a creator</span>
                        </>
                    )}
                </button>
            </div>
        </motion.section>
    );
});

/* ------------------------------------------------------------------ */
/*  Small stat chip                                                   */
/* ------------------------------------------------------------------ */
function StatChip({
    label,
    value,
    loading,
    accent = false,
}: {
    label: string;
    value: number;
    loading: boolean;
    accent?: boolean;
}) {
    return (
        <div className="rounded-xl bg-gray-50 dark:bg-white/[0.06] px-2.5 py-1.5 min-w-0">
            <p className="text-[8.5px] font-bold uppercase tracking-wider
                          text-gray-500 dark:text-gray-400 truncate">
                {label}
            </p>
            <p className={`text-[13px] font-bold tabular-nums leading-tight truncate mt-0.5
                          ${accent ? "text-amber-600 dark:text-amber-400" : "text-gray-900 dark:text-white"}`}>
                {loading ? (
                    <Loader2 className="w-3 h-3 animate-spin opacity-70" />
                ) : (
                    value.toLocaleString()
                )}
            </p>
        </div>
    );
}