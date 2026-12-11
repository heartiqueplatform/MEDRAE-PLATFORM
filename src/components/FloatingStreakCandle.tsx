"use client";
import { useNavigate, useLocation } from "react-router-dom";
import { useEffect, useState, useCallback, memo, useRef } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useUser } from "@supabase/auth-helpers-react";
import {
    X,
    Send,
    Sparkles,
    Trophy,
    RefreshCw,
    Users,
    WifiOff,
    Flame,
    Gift,
    Share2,
    Copy,
    Check,
    Clock,
    BookOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { CenteredModal } from "@/components/ui/CenteredModal";

import {
    getMyReferralCode,
    getMyReferralStats,
    type ReferralStats,
} from "@/lib/referrals";

import SuccessLottie from "@/components/lottie/SuccessLottie";

// ============================================
// ⚡ TEST TOGGLE — flip to false before shipping
// ============================================
const TEST_MODE_ALWAYS_SHOW_WELCOME = false;

// ============================================
// CACHE CONFIG — aggressive caching to save egress
// ============================================
const STREAK_TTL_MS = 6 * 60 * 60 * 1000;      // 6h
const REFERRAL_TTL_MS = 12 * 60 * 60 * 1000;   // 12h
const MESSAGES_CACHE_TTL_MS = 60 * 60 * 1000;  // 60 min

// ============================================
// GREETING + MEDRAE HELPERS
// ============================================
type MedraeLine = { score: number; text: string; tone: "high" | "mid" | "low" };

function pickMedraeLine(score: number, firstName: string): MedraeLine {
    if (score >= 80) return { score, tone: "high", text: `Medrae here, ${firstName}. Your exam readiness is at ${Math.round(score)} percent. You are in strong shape. Keep sharp with a timed Proctored full paper this week.` };
    if (score >= 70) return { score, tone: "high", text: `Medrae here, ${firstName}. Your exam readiness is at ${Math.round(score)} percent. You are nearly there. One more Proctored full paper should seal it.` };
    if (score >= 50) return { score, tone: "mid", text: `Medrae here, ${firstName}. Your exam readiness is at ${Math.round(score)} percent. You are on track. Focus on your weakest units and try a Proctored full paper this week.` };
    if (score >= 30) return { score, tone: "low", text: `Medrae here, ${firstName}. Your exam readiness is at ${Math.round(score)} percent. That is not yet where we want it. Do more questions from Prep Quizzes and sit one Proctored Readiness full paper.` };
    return { score, tone: "low", text: `Medrae here, ${firstName}. Your exam readiness is at ${Math.round(score)} percent. Let us change that. Start with Prep Quizzes today, then attempt a Proctored Readiness full paper.` };
}

function useMedraeReadiness(firstName: string): MedraeLine | null {
    const [line, setLine] = useState<MedraeLine | null>(null);
    useEffect(() => {
        if (typeof window === "undefined") return;
        const read = () => {
            try {
                const raw = localStorage.getItem("medrae_algo_book_cache");
                if (!raw) return;
                const parsed = JSON.parse(raw);
                const score = Number(parsed?.overall_prediction?.predicted_score);
                if (!Number.isFinite(score)) return;
                setLine(pickMedraeLine(score, firstName || "there"));
            } catch { /* silent */ }
        };
        read();
        const onFocus = () => read();
        const onStorage = (e: StorageEvent) => { if (e.key === "medrae_algo_book_cache") read(); };
        window.addEventListener("focus", onFocus);
        window.addEventListener("storage", onStorage);
        return () => { window.removeEventListener("focus", onFocus); window.removeEventListener("storage", onStorage); };
    }, [firstName]);
    return line;
}

function getTimeGreeting(hour: number): string {
    if (hour >= 5 && hour < 12) return "Good morning";
    if (hour >= 12 && hour < 17) return "Good afternoon";
    if (hour >= 17 && hour < 21) return "Good evening";
    return "Good night";
}

// ============================================
// TYPES & CONSTANTS
// ============================================
type EmotionType =
    | "motivated" | "stressed" | "happy" | "focused" | "tired"
    | "confused" | "excited" | "calm" | "anxious" | "grateful";

interface StudentMessage {
    id: string;
    user_id: string;
    display_name: string;
    message: string;
    emotion_type: EmotionType;
    is_anonymous: boolean;
    likes_count: number;
    created_at: string;
    avatar_url: string | null;
    pending?: boolean;
}

interface QueuedPost {
    localId: string;
    user_id: string;
    message: string;
    emotion_type: EmotionType;
    is_anonymous: boolean;
    created_at: string;
}

interface QueuedLike {
    messageId: string;
    queuedAt: number;
}

const EMOTION_CONFIG: Record<EmotionType, { emoji: string; label: string }> = {
    motivated: { emoji: "🔥", label: "Motivated" },
    stressed: { emoji: "😰", label: "Stressed" },
    happy: { emoji: "😊", label: "Happy" },
    focused: { emoji: "🎯", label: "Focused" },
    tired: { emoji: "😴", label: "Tired" },
    confused: { emoji: "🤔", label: "Confused" },
    excited: { emoji: "✨", label: "Excited" },
    calm: { emoji: "🌊", label: "Calm" },
    anxious: { emoji: "😥", label: "Anxious" },
    grateful: { emoji: "🙏", label: "Grateful" },
};

const ENCOURAGEMENT = [
    "Your flame is burning bright.",
    "Consistency compounds.",
    "You showed up. That matters.",
    "Day by day, you are building something.",
    "The streak is yours.",
    "Small steps. Real progress.",
];

// ─── Referral share config ───
const SHARE_IMAGE_PATH = "/medraeshare.jpeg";

const buildShareMessage = (code: string): string =>
    `🎓 I am studying smarter with *Medrae*, a smarter study companion for nursing students.\n\n` +
    `Use my link and we BOTH get FREE Premium:\n` +
    `👉 https://medrae.vercel.app/?ref=${code}\n\n` +
    `You get 1 day free. I get 2. Everyone wins 💚`;

const loadShareImageFile = async (): Promise<File | null> => {
    try {
        const res = await fetch(SHARE_IMAGE_PATH);
        if (!res.ok) return null;
        const blob = await res.blob();
        return new File([blob], "medrae.jpeg", { type: blob.type || "image/jpeg" });
    } catch {
        return null;
    }
};

// ─── Cache keys ───
const MESSAGES_CACHE_KEY = "emotion_messages_cache_v4";
const STREAK_CACHE_KEY = "streak_cache";
const BEST_STREAK_CACHE_KEY = "best_streak_cache";
const REFERRAL_CACHE_KEY = "referral_cache_v1";
const QUEUED_POSTS_KEY = "emotion_queued_posts_v1";
const QUEUED_LIKES_KEY = "emotion_queued_likes_v1";
const FETCH_TIMEOUT_MS = 5000;

const DEFAULT_MESSAGES: StudentMessage[] = [
    {
        id: "default-1",
        user_id: "system",
        display_name: "Medrae Community",
        message: "Be the first to share how you are feeling today.",
        emotion_type: "motivated",
        is_anonymous: true,
        likes_count: 0,
        created_at: new Date().toISOString(),
        avatar_url: null,
    },
];

// ============================================
// SAFE STORAGE HELPERS
// ============================================

const safeGetItem = (key: string): string | null => {
    try { return localStorage.getItem(key); } catch { return null; }
};
const safeSetItem = (key: string, value: string): void => {
    try { localStorage.setItem(key, value); } catch { }
};
const todayStr = () => new Date().toISOString().split("T")[0];

const readCachedMessages = (): StudentMessage[] | null => {
    try {
        const raw = safeGetItem(MESSAGES_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.data)) return null;
        if (Date.now() - (parsed.ts || 0) > MESSAGES_CACHE_TTL_MS) return null;
        if (parsed.data.length === 0) return null;
        return parsed.data as StudentMessage[];
    } catch { return null; }
};

const writeCachedMessages = (msgs: StudentMessage[]) => {
    if (!msgs || msgs.length === 0) return;
    safeSetItem(MESSAGES_CACHE_KEY, JSON.stringify({ data: msgs, ts: Date.now() }));
};

// ─── Referral cache ───
interface ReferralCache {
    code: string | null;
    stats: ReferralStats | null;
    ts: number;
}

const readCachedReferral = (): ReferralCache | null => {
    try {
        const raw = safeGetItem(REFERRAL_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as ReferralCache;
        if (Date.now() - (parsed.ts || 0) > REFERRAL_TTL_MS) return null;
        return parsed;
    } catch { return null; }
};

const writeCachedReferral = (code: string | null, stats: ReferralStats | null) => {
    safeSetItem(REFERRAL_CACHE_KEY, JSON.stringify({ code, stats, ts: Date.now() }));
};

const readQueuedPosts = (): QueuedPost[] => {
    try {
        const raw = safeGetItem(QUEUED_POSTS_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
};
const writeQueuedPosts = (queue: QueuedPost[]) => {
    safeSetItem(QUEUED_POSTS_KEY, JSON.stringify(queue));
};
const readQueuedLikes = (): QueuedLike[] => {
    try {
        const raw = safeGetItem(QUEUED_LIKES_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
};
const writeQueuedLikes = (queue: QueuedLike[]) => {
    safeSetItem(QUEUED_LIKES_KEY, JSON.stringify(queue));
};

// ============================================
// NETWORK DETECTION
// ============================================

let _onlineCache: { value: boolean; ts: number } | null = null;
const ONLINE_CACHE_MS = 3000;

const quickOnlineCheck = (): boolean => {
    if (typeof navigator === "undefined") return true;
    return navigator.onLine !== false;
};

const realReachabilityCheck = async (timeoutMs = 1500): Promise<boolean> => {
    if (!quickOnlineCheck()) return false;
    if (_onlineCache && Date.now() - _onlineCache.ts < ONLINE_CACHE_MS) {
        return _onlineCache.value;
    }
    if (typeof fetch !== "function") return true;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        await fetch("https://www.gstatic.com/generate_204", {
            method: "GET",
            cache: "no-store",
            mode: "no-cors",
            signal: controller.signal,
        });
        clearTimeout(timer);
        _onlineCache = { value: true, ts: Date.now() };
        return true;
    } catch {
        clearTimeout(timer);
        _onlineCache = { value: false, ts: Date.now() };
        return false;
    }
};

const invalidateOnlineCache = () => { _onlineCache = null; };

const useOnlineStatus = () => {
    const [isOnline, setIsOnline] = useState<boolean>(() => quickOnlineCheck());
    useEffect(() => {
        let cancelled = false;
        const handleOnline = async () => {
            invalidateOnlineCache();
            const real = await realReachabilityCheck(1500);
            if (!cancelled) setIsOnline(real);
        };
        const handleOffline = () => {
            invalidateOnlineCache();
            if (!cancelled) setIsOnline(false);
        };
        window.addEventListener("online", handleOnline);
        window.addEventListener("offline", handleOffline);
        realReachabilityCheck(1500).then((real) => {
            if (!cancelled) setIsOnline(real);
        });
        return () => {
            cancelled = true;
            window.removeEventListener("online", handleOnline);
            window.removeEventListener("offline", handleOffline);
        };
    }, []);
    return isOnline;
};

// ============================================
// OFFLINE BANNER
// ============================================

const OfflineBanner = ({ pendingCount }: { pendingCount: number }) => (
    <div className="px-4 py-1.5 bg-amber-50 dark:bg-amber-950/30 flex items-center justify-center gap-2">
        <WifiOff size={12} className="text-amber-600 dark:text-amber-400" />
        <p className="text-[10.5px] text-amber-700 dark:text-amber-300">
            {pendingCount > 0
                ? `Offline · ${pendingCount} ${pendingCount === 1 ? "item" : "items"} will sync`
                : "Offline · showing saved data"}
        </p>
    </div>
);

// ============================================
// 🎁 REFERRAL SHARE MODAL
// ============================================

const ReferralShareModal = memo(
    ({
        isOpen,
        onClose,
        referralCode,
        referralStats,
    }: {
        isOpen: boolean;
        onClose: () => void;
        referralCode: string | null;
        referralStats?: ReferralStats | null;
    }) => {
        const [copied, setCopied] = useState(false);

        useEffect(() => {
            if (isOpen) setCopied(false);
        }, [isOpen]);

        const shareUrl = referralCode ? `https://medrae.vercel.app/?ref=${referralCode}` : "";
        const shareMessage = referralCode ? buildShareMessage(referralCode) : "";

        const handleShareWhatsApp = useCallback(() => {
            if (!referralCode) return;
            window.open(`https://wa.me/?text=${encodeURIComponent(shareMessage)}`, "_blank");
        }, [referralCode, shareMessage]);

        const handleShareTelegram = useCallback(() => {
            if (!referralCode) return;
            window.open(
                `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(
                    "🎓 Study smarter with Medrae Nursing. Join through my link and we both unlock FREE Premium access!"
                )}`,
                "_blank"
            );
        }, [referralCode, shareUrl]);

        const handleCopy = useCallback(async () => {
            if (!referralCode) return;
            try {
                await navigator.clipboard.writeText(shareMessage);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
            } catch { /* ignore */ }
        }, [referralCode, shareMessage]);

        const handleShareNative = useCallback(async () => {
            if (!referralCode) return;
            const text = "🎓 Use my link and we BOTH get FREE Premium:";
            if (navigator.canShare) {
                const file = await loadShareImageFile();
                if (file && navigator.canShare({ files: [file] })) {
                    try {
                        await navigator.share({
                            files: [file],
                            title: "Medrae Nursing · Your smarter companion for nursing education.",
                            text: `${text}\n${shareUrl}`,
                        });
                        return;
                    } catch { /* cancelled */ }
                }
            }
            if (navigator.share) {
                try {
                    await navigator.share({
                        title: "Medrae Nursing · Your smarter companion for nursing education.",
                        text,
                        url: shareUrl,
                    });
                    return;
                } catch { /* cancelled */ }
            }
            handleCopy();
        }, [referralCode, shareUrl, handleCopy]);

        return (
            <CenteredModal
                open={isOpen}
                onClose={onClose}
                hideHeader
                maxWidthClass="max-w-md"
                maxHeight="90vh"
                fullBleedTop
            >
                <div className="bg-gradient-to-br from-violet-600 via-purple-600 to-fuchsia-600 px-5 py-5 relative overflow-hidden">
                    <div className="absolute -top-12 -right-12 w-40 h-40 bg-white/10 rounded-full blur-2xl pointer-events-none" />

                    <button
                        onClick={onClose}
                        aria-label="Close"
                        className="absolute top-3 right-3 p-2 rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors"
                    >
                        <X size={16} />
                    </button>

                    <div className="relative">
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider bg-white/20 backdrop-blur px-2 py-0.5 rounded-full text-white mb-2">
                            <Flame size={10} /> Limited reward
                        </span>

                        <h3 className="text-lg font-semibold text-white leading-tight">
                            Get <span className="text-yellow-300">FREE Premium</span>{" "}
                            for every friend
                        </h3>
                    </div>
                </div>

                <div className="px-5 py-4 space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-center">
                            <p className="text-2xl font-bold text-violet-600 dark:text-violet-400 leading-none">+2</p>
                            <p className="text-[9.5px] font-semibold uppercase tracking-wide mt-1 text-slate-500 dark:text-slate-400">
                                Days for you
                            </p>
                        </div>
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-center">
                            <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 leading-none">+1</p>
                            <p className="text-[9.5px] font-semibold uppercase tracking-wide mt-1 text-slate-500 dark:text-slate-400">
                                Day for them
                            </p>
                        </div>
                    </div>

                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800 px-3 py-2.5 space-y-1.5">
                        <div className="flex items-start gap-2">
                            <Clock className="w-3.5 h-3.5 text-violet-500 flex-shrink-0 mt-0.5" />
                            <p className="text-[11.5px] font-medium text-slate-900 dark:text-white leading-snug">
                                Premium <strong>stacks</strong>. Five friends means ten days free.
                            </p>
                        </div>
                        <div className="flex items-start gap-2">
                            <BookOpen className="w-3.5 h-3.5 text-violet-500 flex-shrink-0 mt-0.5" />
                            <p className="text-[11.5px] font-medium text-slate-900 dark:text-white leading-snug">
                                More days means more practice questions and analytics.
                            </p>
                        </div>
                    </div>

                    {referralStats && referralStats.invites > 0 && (
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-800 px-3 py-2 flex items-center justify-center gap-3 text-[10.5px] font-semibold text-slate-900 dark:text-white">
                            <span className="flex items-center gap-1">
                                <Users className="w-3 h-3 text-emerald-600" />
                                {referralStats.invites} joined
                            </span>
                            <span className="text-slate-300 dark:text-slate-600">·</span>
                            <span className="flex items-center gap-1">
                                <Gift className="w-3 h-3 text-violet-600" />
                                {referralStats.daysEarned} days earned
                            </span>
                        </div>
                    )}
                </div>

                <div className="px-5 pt-2 pb-4 space-y-2">
                    <button
                        onClick={handleShareWhatsApp}
                        disabled={!referralCode}
                        className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[13px] flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-40"
                    >
                        <Share2 size={15} />
                        Share on WhatsApp
                    </button>

                    <div className="grid grid-cols-3 gap-1.5">
                        <button
                            onClick={handleShareTelegram}
                            disabled={!referralCode}
                            className="h-10 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold text-[11px] flex flex-col items-center justify-center gap-0.5 active:scale-[0.97] transition-transform disabled:opacity-40"
                        >
                            <Send size={13} />
                            Telegram
                        </button>
                        <button
                            onClick={handleShareNative}
                            disabled={!referralCode}
                            className="h-10 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold text-[11px] flex flex-col items-center justify-center gap-0.5 active:scale-[0.97] transition-transform disabled:opacity-40"
                        >
                            <Flame size={13} />
                            More
                        </button>
                        <button
                            onClick={handleCopy}
                            disabled={!referralCode}
                            className="h-10 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold text-[11px] flex flex-col items-center justify-center gap-0.5 active:scale-[0.97] transition-transform disabled:opacity-40"
                        >
                            {copied ? <Check size={13} /> : <Copy size={13} />}
                            {copied ? "Copied" : "Copy"}
                        </button>
                    </div>

                    <button
                        onClick={onClose}
                        className="w-full text-center text-[11px] font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 py-1 transition-colors"
                    >
                        Maybe later
                    </button>
                </div>
            </CenteredModal>
        );
    }
);
ReferralShareModal.displayName = "ReferralShareModal";

// ============================================
// 🎯 MAIN WELCOME MODAL
// ============================================
const StreakWelcomeModal = memo(
    ({
        name,
        streak,
        bestStreak,
        isOnline,
        pendingCount,
        hasReferral,
        referralStats,
        onClose,
        onShareFeeling,
        onViewCommunity,
        onResuscitateClick,
        onOpenReferral,
    }: {
        name: string;
        streak: number | null;
        bestStreak: number | null;
        isOnline: boolean;
        pendingCount: number;
        hasReferral: boolean;
        referralStats?: ReferralStats | null;
        onClose: () => void;
        onShareFeeling: () => void;
        onViewCommunity: () => void;
        onResuscitateClick: () => void;
        onOpenReferral: () => void;
    }) => {
        const medrae = useMedraeReadiness(name || "there");
        const message = medrae?.text ?? ENCOURAGEMENT[(streak ?? 0) % ENCOURAGEMENT.length];
        const greeting = getTimeGreeting(new Date().getHours());
        const dateLine = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
        const clock = new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
        const canResuscitate = bestStreak != null && streak != null && bestStreak > streak;

        return (
            <CenteredModal
                open
                onClose={onClose}
                hideHeader
                maxWidthClass="max-w-sm"
                maxHeight="90vh"
            >
                {!isOnline && <OfflineBanner pendingCount={pendingCount} />}

                {/* ── HERO ── */}
                <div className="px-5 pt-5 pb-3 text-center">
                    {streak != null && streak > 0 && (
                        <div className="relative w-24 h-24 mx-auto -mt-1 mb-1">
                            <div className="absolute inset-0">
                                <SuccessLottie loop={false} />
                            </div>
                        </div>
                    )}

                    <h2 className="text-lg font-semibold text-slate-900 dark:text-white leading-tight">
                        {greeting}, {name}
                    </h2>
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {dateLine} · {clock}
                    </p>

                    <div className="mt-3 inline-flex items-baseline justify-center gap-1.5 min-h-[44px]">
                        <Flame className="w-6 h-6 text-amber-500 self-center" />
                        {streak == null ? (
                            <span
                                className="inline-block h-9 w-16 rounded-lg bg-slate-200 dark:bg-slate-700 animate-pulse"
                                aria-label="Loading streak"
                            />
                        ) : (
                            <>
                                <span className="text-4xl font-bold text-slate-900 dark:text-white tracking-tight leading-none">
                                    {streak}
                                </span>
                                <span className="text-sm font-medium text-slate-500 dark:text-slate-400 self-center">
                                    {streak === 1 ? "day" : "days"}
                                </span>
                            </>
                        )}
                    </div>

                    {bestStreak != null && bestStreak > 0 && (
                        <div className="mt-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                            <Trophy size={10} className="text-amber-500" />
                            Best {bestStreak}
                        </div>
                    )}

                    <p className="mt-3 text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed px-2">
                        {message}
                    </p>
                </div>

                {/* ── ACTIONS ── */}
                <div className="px-5 pb-4 space-y-1.5">
                    {canResuscitate && (
                        <button
                            onClick={onResuscitateClick}
                            className="w-full h-10 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold text-[12.5px] flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
                        >
                            <RefreshCw size={13} />
                            Restore your best streak
                        </button>
                    )}

                    <button
                        onClick={onShareFeeling}
                        className="w-full h-10 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold text-[12.5px] flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
                    >
                        <Send size={13} />
                        Share how you feel
                    </button>

                    <div className="grid grid-cols-2 gap-1.5">
                        <button
                            onClick={onViewCommunity}
                            className="h-10 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-[12px] flex items-center justify-center gap-1.5 active:scale-[0.98] transition-colors"
                        >
                            <Users size={13} />
                            Community
                        </button>
                        <button
                            onClick={onOpenReferral}
                            disabled={!hasReferral}
                            className="h-10 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white font-semibold text-[12px] flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                            <Gift size={13} />
                            Earn Premium
                        </button>
                    </div>
                </div>

                <div className="px-5 pb-3">
                    <p className="text-[9.5px] text-center text-slate-400 dark:text-slate-500 flex items-center justify-center gap-1">
                        <Sparkles size={9} />
                        One check in a day. That is it.
                    </p>
                </div>
            </CenteredModal>
        );
    }
);
StreakWelcomeModal.displayName = "StreakWelcomeModal";

// ============================================
// 💬 COMMUNITY FEED
// ============================================

const CommunityFeedModal = memo(
    ({
        messages,
        isLoading,
        isOnline,
        pendingCount,
        onClose,
        onLike,
        onShareFeeling,
    }: {
        messages: StudentMessage[];
        isLoading: boolean;
        isOnline: boolean;
        pendingCount: number;
        onClose: () => void;
        onLike: (id: string) => void;
        onShareFeeling: () => void;
    }) => {
        return (
            <CenteredModal
                open
                onClose={onClose}
                title="Community pulse"
                subtitle="Real feelings from real students"
                maxWidthClass="max-w-md"
                maxHeight="90vh"
            >
                {!isOnline && <OfflineBanner pendingCount={pendingCount} />}

                <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
                    {isLoading && messages.length === 0 && (
                        <>
                            {[0, 1, 2].map((i) => (
                                <div
                                    key={i}
                                    className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 animate-pulse"
                                >
                                    <div className="h-2.5 w-20 bg-slate-200 dark:bg-slate-700 rounded mb-2.5" />
                                    <div className="h-2.5 w-full bg-slate-200 dark:bg-slate-700 rounded mb-1.5" />
                                    <div className="h-2.5 w-2/3 bg-slate-200 dark:bg-slate-700 rounded" />
                                </div>
                            ))}
                        </>
                    )}

                    {!isLoading && messages.length === 0 && (
                        <div className="text-center py-12">
                            <p className="text-[13px] text-slate-500 dark:text-slate-400">
                                No messages yet. Be the first.
                            </p>
                        </div>
                    )}

                    {messages.map((msg) => {
                        const cfg = EMOTION_CONFIG[msg.emotion_type] ?? EMOTION_CONFIG.motivated;
                        return (
                            <div
                                key={msg.id}
                                className={`p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 ${msg.pending ? "opacity-60" : ""}`}
                            >
                                <div className="flex items-center gap-2 mb-1.5">
                                    <span className="text-base leading-none">{cfg.emoji}</span>
                                    <span className="text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 truncate">
                                        {msg.display_name}
                                    </span>
                                    <span className="text-[9.5px] text-slate-400 dark:text-slate-500 ml-auto tabular-nums">
                                        {msg.pending
                                            ? "sending…"
                                            : new Date(msg.created_at).toLocaleTimeString([], {
                                                hour: "2-digit",
                                                minute: "2-digit",
                                            })}
                                    </span>
                                </div>

                                <p className="text-[12.5px] text-slate-700 dark:text-slate-200 leading-relaxed break-words">
                                    {msg.message}
                                </p>

                                <div className="mt-2.5 flex items-center justify-between">
                                    <span className="text-[9px] uppercase tracking-wider font-semibold text-slate-400 dark:text-slate-500">
                                        {cfg.label}
                                    </span>
                                    <button
                                        onClick={() => onLike(msg.id)}
                                        disabled={msg.pending}
                                        className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-red-500 disabled:opacity-40 transition-colors"
                                    >
                                        ♥ {msg.likes_count || 0}
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>

                <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800">
                    <button
                        onClick={onShareFeeling}
                        className="w-full h-10 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold text-[12.5px] flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
                    >
                        <Send size={13} />
                        Share your feeling
                    </button>
                </div>
            </CenteredModal>
        );
    }
);
CommunityFeedModal.displayName = "CommunityFeedModal";

// ============================================
// ✍️ POST MODAL
// ============================================

const EmotionPostModal = memo(
    ({
        isOpen,
        isOnline,
        onClose,
        onSubmit,
    }: {
        isOpen: boolean;
        isOnline: boolean;
        onClose: () => void;
        onSubmit: (message: string, emotion: EmotionType, isAnonymous: boolean) => void;
    }) => {
        const [message, setMessage] = useState("");
        const [selectedEmotion, setSelectedEmotion] = useState<EmotionType>("motivated");
        const [isAnonymous, setIsAnonymous] = useState(false);
        const [isSubmitting, setIsSubmitting] = useState(false);

        const emotionOptions = Object.entries(EMOTION_CONFIG) as [
            EmotionType,
            typeof EMOTION_CONFIG[EmotionType]
        ][];

        const handleSubmit = useCallback(async () => {
            if (!message.trim()) return;
            setIsSubmitting(true);
            try {
                await onSubmit(message.trim(), selectedEmotion, isAnonymous);
                setMessage("");
                onClose();
            } catch (error) {
                console.error("Error posting:", error);
            } finally {
                setIsSubmitting(false);
            }
        }, [message, selectedEmotion, isAnonymous, onSubmit, onClose]);

        return (
            <CenteredModal
                open={isOpen}
                onClose={onClose}
                hideHeader
                maxWidthClass="max-w-md"
                maxHeight="90vh"

            >
                <div className="px-5 pb-5">
                    {!isOnline && (
                        <div className="mb-3 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 flex items-start gap-2">
                            <WifiOff size={12} className="text-amber-600 mt-0.5 flex-shrink-0" />
                            <p className="text-[10.5px] text-amber-700 dark:text-amber-300 leading-snug">
                                You are offline. This will post automatically when you reconnect.
                            </p>
                        </div>
                    )}

                    <div className="grid grid-cols-5 gap-1.5 mb-3">
                        {emotionOptions.map(([key, cfg]) => (
                            <button
                                key={key}
                                onClick={() => setSelectedEmotion(key)}
                                className={`p-2 rounded-xl text-center transition-all ${selectedEmotion === key
                                    ? "bg-amber-50 dark:bg-amber-950/30 border-2 border-amber-500"
                                    : "hover:bg-slate-50 dark:hover:bg-slate-800"
                                    }`}
                            >
                                <div className="text-lg leading-none">{cfg.emoji}</div>
                                <div className="text-[8.5px] font-medium text-slate-500 dark:text-slate-400 mt-1 truncate">
                                    {cfg.label.slice(0, 4)}
                                </div>
                            </button>
                        ))}
                    </div>

                    <textarea
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Say it in your own words…"
                        className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-[12.5px] resize-none focus:outline-none focus:ring-2 focus:ring-amber-500 transition-all leading-relaxed"
                        rows={3}
                        maxLength={200}
                    />
                    <div className="text-right text-[9.5px] text-slate-400 mt-1 tabular-nums">
                        {message.length}/200
                    </div>

                    <label className="flex items-center gap-2 mt-2 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={isAnonymous}
                            onChange={(e) => setIsAnonymous(e.target.checked)}
                            className="w-3.5 h-3.5 rounded accent-amber-500"
                        />
                        <span className="text-[11.5px] text-slate-600 dark:text-slate-400">
                            Post anonymously
                        </span>
                    </label>

                    <button
                        onClick={handleSubmit}
                        disabled={!message.trim() || isSubmitting}
                        className="w-full h-10 mt-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold text-[12.5px] transition-colors disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98]"
                    >
                        {isSubmitting
                            ? "Posting…"
                            : isOnline
                                ? "Share feeling"
                                : "Save for later"}
                    </button>
                </div>
            </CenteredModal>
        );
    }
);
EmotionPostModal.displayName = "EmotionPostModal";

// ============================================
// 🏠 MAIN COMPONENT
// ============================================
// Routes where the welcome modal must NEVER appear (public / auth pages)
const BLOCKED_ROUTES = [
    "/",
    "/login",
    "/register",
    "/signup",
    "/reset-password",
    "/forgot-password",
    "/privacy",
    "/terms",
    "/auth",
];

export default function StreakCandleWelcome() {
    const user = useUser();
    const isOnline = useOnlineStatus();
    const navigate = useNavigate();
    const location = useLocation();

    // 🔒 Guard: never show on public / auth pages
    const isBlockedRoute = BLOCKED_ROUTES.some((route) =>
        route === "/"
            ? location.pathname === "/"
            : location.pathname === route || location.pathname.startsWith(route + "/")
    );

    // 🔒 Guard: never show if there is no authenticated user
    const hasUser = !!user?.id;
    const [firstName, setFirstName] = useState<string>("Nurse");

    useEffect(() => {
        if (typeof window === "undefined") return;

        const readCached = (): string | null => {
            const keys = ["profile_cache_v1", "app_user_profile_cache", "userProfile"];
            for (const key of keys) {
                try {
                    const raw = localStorage.getItem(key);
                    if (!raw) continue;
                    const parsed = JSON.parse(raw);
                    const data = parsed?.data ?? parsed;
                    const name = data?.name;
                    if (name && name !== "Unknown User" && name !== "Unknown") {
                        return String(name).split(" ")[0];
                    }
                } catch { /* ignore */ }
            }
            const stored = localStorage.getItem("userName");
            if (stored) return stored.split(" ")[0];
            return null;
        };

        const cached = readCached();
        if (cached) setFirstName(cached);

        if (!user?.id) return;
        let cancelled = false;

        (async () => {
            try {
                const { data, error } = await supabase
                    .from("profiles")
                    .select("name")
                    .eq("user_id", user.id)
                    .maybeSingle();

                if (cancelled || error || !data?.name) return;
                const first = String(data.name).trim().split(" ")[0];
                if (first && first !== "Unknown") setFirstName(first);
            } catch { /* silent */ }
        })();

        return () => { cancelled = true; };
    }, [user?.id]);

    useEffect(() => {
        const onProfileUpdate = (e: Event) => {
            const detail = (e as CustomEvent<{ profile?: { name?: string } }>).detail;
            const name = detail?.profile?.name;
            if (name && name !== "Unknown User" && name !== "Unknown") {
                setFirstName(String(name).split(" ")[0]);
            }
        };
        window.addEventListener("profile-updated", onProfileUpdate);
        window.addEventListener("profileUpdated", onProfileUpdate);
        return () => {
            window.removeEventListener("profile-updated", onProfileUpdate);
            window.removeEventListener("profileUpdated", onProfileUpdate);
        };
    }, []);

    const initialStreak = (() => {
        try {
            const raw = safeGetItem(STREAK_CACHE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (typeof parsed.streakValue === "number") return parsed.streakValue;
        } catch { }
        return null;
    })();

    const initialBestStreak = (() => {
        try {
            const raw = safeGetItem(BEST_STREAK_CACHE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (typeof parsed.bestValue === "number") return parsed.bestValue;
        } catch { }
        return null;
    })();

    // Hydrate referral from cache immediately
    const cachedReferral = readCachedReferral();

    const [streak, setStreak] = useState<number | null>(initialStreak);
    const [bestStreak, setBestStreak] = useState<number | null>(initialBestStreak);
    const [showWelcome, setShowWelcome] = useState(false);
    const [showCommunity, setShowCommunity] = useState(false);
    const [showPostModal, setShowPostModal] = useState(false);
    const [showReferralModal, setShowReferralModal] = useState(false);

    const [referralCode, setReferralCode] = useState<string | null>(cachedReferral?.code ?? null);
    const [referralStats, setReferralStats] = useState<ReferralStats | null>(cachedReferral?.stats ?? null);

    const [messages, setMessages] = useState<StudentMessage[]>(() => {
        const cached = readCachedMessages();
        return cached && cached.length > 0 ? cached : DEFAULT_MESSAGES;
    });
    const [isLoading, setIsLoading] = useState(false);
    const [isReady, setIsReady] = useState(() => initialStreak != null);
    const [pendingCount, setPendingCount] = useState(0);

    const hasFetchedStreak = useRef(false);
    const hasFetchedMessages = useRef(false);
    const mounted = useRef(true);
    const wasOnlineRef = useRef(isOnline);
    const flushingRef = useRef(false);

    const saveStreakToCache = useCallback((streakValue: number, bestValue?: number) => {
        safeSetItem(STREAK_CACHE_KEY, JSON.stringify({ streakValue, date: todayStr(), ts: Date.now() }));
        if (typeof bestValue === "number") {
            safeSetItem(BEST_STREAK_CACHE_KEY, JSON.stringify({ bestValue, date: todayStr(), ts: Date.now() }));
        }
    }, []);

    /* ── Referral, cache first, fetch only if stale ── */
    useEffect(() => {
        if (!user?.id) return;

        const cached = readCachedReferral();
        if (cached) {
            setReferralCode(cached.code);
            setReferralStats(cached.stats);
            return;
        }

        let cancelled = false;
        (async () => {
            try {
                const [code, stats] = await Promise.all([
                    getMyReferralCode(user.id),
                    getMyReferralStats(user.id),
                ]);
                if (cancelled) return;
                setReferralCode(code);
                setReferralStats(stats);
                writeCachedReferral(code, stats);
            } catch { /* silent */ }
        })();
        return () => { cancelled = true; };
    }, [user?.id]);

    /* ── Streak, cache first (6h TTL), fetch only if stale ── */
    const fetchStreakData = useCallback(async (force = false) => {
        if (!user?.id) return;

        if (!force) {
            try {
                const raw = safeGetItem(STREAK_CACHE_KEY);
                if (raw) {
                    const parsed = JSON.parse(raw);
                    const ts = parsed?.ts ?? 0;
                    if (Date.now() - ts < STREAK_TTL_MS && typeof parsed.streakValue === "number") {
                        if (mounted.current) {
                            setStreak(parsed.streakValue);
                            const bestRaw = safeGetItem(BEST_STREAK_CACHE_KEY);
                            if (bestRaw) {
                                const best = JSON.parse(bestRaw);
                                if (typeof best.bestValue === "number") setBestStreak(best.bestValue);
                            }
                        }
                        return;
                    }
                }
            } catch { }
        }

        if (!quickOnlineCheck()) return;
        const reachable = await realReachabilityCheck(1500);
        if (!reachable) return;

        const withTimeout = <T,>(p: PromiseLike<T>, ms: number): Promise<T> =>
            new Promise<T>((resolve, reject) => {
                const timer = setTimeout(() => reject(new Error("timeout")), ms);
                Promise.resolve(p).then(
                    (v) => { clearTimeout(timer); resolve(v); },
                    (e) => { clearTimeout(timer); reject(e); }
                );
            });

        try {
            const primary = supabase
                .from("user_streak_summary")
                .select("current_streak, best_streak")
                .eq("user_id", user.id)
                .maybeSingle();

            const { data, error } = await withTimeout(primary, FETCH_TIMEOUT_MS);

            if (!error && data) {
                const cs = data.current_streak ?? 0;
                const cb = data.best_streak ?? cs;
                if (mounted.current) {
                    setStreak(cs);
                    setBestStreak(cb);
                    saveStreakToCache(cs, cb);
                }
                return;
            }

            const fallback = supabase
                .from("login_activity")
                .select("streak, best_streak")
                .eq("user_id", user.id)
                .order("login_date", { ascending: false })
                .limit(1);

            const { data: fb, error: fbErr } = await withTimeout(fallback, FETCH_TIMEOUT_MS);
            if (!fbErr && fb && fb.length > 0) {
                const cs = fb[0].streak ?? 0;
                const cb = fb[0].best_streak ?? cs;
                if (mounted.current) {
                    setStreak(cs);
                    setBestStreak(cb);
                    saveStreakToCache(cs, cb);
                }
            }
        } catch {
            console.warn("Streak fetch skipped");
        }
    }, [user?.id, saveStreakToCache]);

    const fetchMessages = useCallback(async () => {
        const cached = readCachedMessages();
        if (cached && cached.length > 0) {
            setMessages(cached);
            setIsLoading(false);
        } else {
            if (!quickOnlineCheck()) { setIsLoading(false); return; }
            setIsLoading(true);
        }

        const reachable = await realReachabilityCheck(1500);
        if (!reachable) { setIsLoading(false); return; }

        const withTimeout = <T,>(p: PromiseLike<T>, ms: number): Promise<T> =>
            new Promise<T>((resolve, reject) => {
                const timer = setTimeout(() => reject(new Error("timeout")), ms);
                Promise.resolve(p).then(
                    (v) => { clearTimeout(timer); resolve(v); },
                    (e) => { clearTimeout(timer); reject(e); }
                );
            });

        try {
            const primary = supabase
                .from("emotion_messages_with_profiles")
                .select("*")
                .limit(20);

            const { data, error } = await withTimeout(primary, FETCH_TIMEOUT_MS);

            if (error) {
                const fallback = supabase
                    .from("student_messages")
                    .select(`*, profiles:user_id (name, avatar_url)`)
                    .limit(20)
                    .order("created_at", { ascending: false });

                const { data: dd, error: de } = await withTimeout(fallback, FETCH_TIMEOUT_MS);
                if (de) throw de;

                if (dd && dd.length > 0) {
                    const formatted: StudentMessage[] = dd.map((msg: any) => ({
                        id: msg.id,
                        user_id: msg.user_id,
                        display_name: msg.is_anonymous ? "Anonymous Student" : msg.profiles?.name || "Student",
                        message: msg.message,
                        emotion_type: msg.emotion_type,
                        is_anonymous: msg.is_anonymous,
                        likes_count: msg.likes_count || 0,
                        created_at: msg.created_at,
                        avatar_url: msg.profiles?.avatar_url || null,
                    }));
                    if (mounted.current) {
                        setMessages(formatted);
                        writeCachedMessages(formatted);
                    }
                }
                return;
            }

            if (data && data.length > 0 && mounted.current) {
                setMessages(data);
                writeCachedMessages(data);
            }
        } catch {
            console.warn("Message fetch skipped");
        } finally {
            if (mounted.current) setIsLoading(false);
        }
    }, []);

    const flushQueue = useCallback(async () => {
        if (flushingRef.current) return;
        if (!user?.id) return;
        if (!quickOnlineCheck()) return;
        const reachable = await realReachabilityCheck(1500);
        if (!reachable) return;

        flushingRef.current = true;
        try {
            const likeQueue = readQueuedLikes();
            if (likeQueue.length > 0) {
                const remaining: QueuedLike[] = [];
                for (const item of likeQueue) {
                    try {
                        await supabase.rpc("emotion_increment_likes", { message_id: item.messageId });
                    } catch {
                        remaining.push(item);
                    }
                }
                writeQueuedLikes(remaining);
            }

            const postQueue = readQueuedPosts();
            if (postQueue.length > 0) {
                const remaining: QueuedPost[] = [];
                for (const item of postQueue) {
                    try {
                        const { data, error } = await supabase
                            .from("student_messages")
                            .insert([{
                                user_id: item.user_id,
                                message: item.message,
                                emotion_type: item.emotion_type,
                                is_anonymous: item.is_anonymous,
                            }])
                            .select()
                            .single();

                        if (error) throw error;

                        if (data) {
                            setMessages((prev) => {
                                const next = prev.map((m) =>
                                    m.id === item.localId
                                        ? { ...m, id: data.id, created_at: data.created_at, pending: false }
                                        : m
                                );
                                writeCachedMessages(next.filter((m) => !m.pending));
                                return next;
                            });
                        }
                    } catch {
                        remaining.push(item);
                    }
                }
                writeQueuedPosts(remaining);
            }

            const total = readQueuedPosts().length + readQueuedLikes().length;
            if (mounted.current) setPendingCount(total);
            if (total === 0) fetchMessages();
        } finally {
            flushingRef.current = false;
        }
    }, [user?.id, fetchMessages]);

    useEffect(() => {
        const posts = readQueuedPosts();
        const likes = readQueuedLikes();
        setPendingCount(posts.length + likes.length);

        if (posts.length > 0) {
            setMessages((prev) => {
                const pendingMessages: StudentMessage[] = posts.map((p) => ({
                    id: p.localId,
                    user_id: p.user_id,
                    display_name: p.is_anonymous ? "Anonymous Student" : "You",
                    message: p.message,
                    emotion_type: p.emotion_type,
                    is_anonymous: p.is_anonymous,
                    likes_count: 0,
                    created_at: p.created_at,
                    avatar_url: null,
                    pending: true,
                }));
                const existingIds = new Set(prev.map((m) => m.id));
                const merged = [...pendingMessages.filter((p) => !existingIds.has(p.id)), ...prev];
                return merged.slice(0, 20);
            });
        }
    }, []);

    const handleLike = useCallback(async (messageId: string) => {
        if (
            messageId.startsWith("local-") ||
            messageId.startsWith("default-") ||
            messageId.startsWith("note-")
        ) return;

        setMessages((prev) => {
            const next = prev.map((m) =>
                m.id === messageId ? { ...m, likes_count: (m.likes_count || 0) + 1 } : m
            );
            writeCachedMessages(next.filter((m) => !m.pending));
            return next;
        });

        if (!quickOnlineCheck()) {
            const q = readQueuedLikes();
            q.push({ messageId, queuedAt: Date.now() });
            writeQueuedLikes(q);
            setPendingCount(readQueuedPosts().length + q.length);
            return;
        }

        try {
            await supabase.rpc("emotion_increment_likes", { message_id: messageId });
        } catch {
            const q = readQueuedLikes();
            q.push({ messageId, queuedAt: Date.now() });
            writeQueuedLikes(q);
            setPendingCount(readQueuedPosts().length + q.length);
        }
    }, []);

    const handlePostMessage = useCallback(
        async (message: string, emotion: EmotionType, isAnonymous: boolean) => {
            if (!user?.id) return;

            const optimisticId = `local-${Date.now()}`;
            const optimistic: StudentMessage = {
                id: optimisticId,
                user_id: user.id,
                display_name: isAnonymous ? "Anonymous Student" : "You",
                message,
                emotion_type: emotion,
                is_anonymous: isAnonymous,
                likes_count: 0,
                created_at: new Date().toISOString(),
                avatar_url: null,
                pending: true,
            };

            setMessages((prev) => {
                const next = [optimistic, ...prev].slice(0, 20);
                writeCachedMessages(next.filter((m) => !m.pending));
                return next;
            });

            const queueIt = () => {
                const q = readQueuedPosts();
                q.push({
                    localId: optimisticId,
                    user_id: user.id,
                    message,
                    emotion_type: emotion,
                    is_anonymous: isAnonymous,
                    created_at: optimistic.created_at,
                });
                writeQueuedPosts(q);
                setPendingCount(q.length + readQueuedLikes().length);
            };

            if (!quickOnlineCheck()) {
                queueIt();
                setShowPostModal(false);
                return;
            }

            try {
                const { data, error } = await supabase
                    .from("student_messages")
                    .insert([{
                        user_id: user.id,
                        message,
                        emotion_type: emotion,
                        is_anonymous: isAnonymous,
                    }])
                    .select()
                    .single();

                if (error) throw error;

                if (data) {
                    setMessages((prev) => {
                        const next = prev.map((m) =>
                            m.id === optimisticId
                                ? { ...m, id: data.id, created_at: data.created_at, pending: false }
                                : m
                        );
                        writeCachedMessages(next.filter((m) => !m.pending));
                        return next;
                    });
                }
                setShowPostModal(false);
            } catch {
                queueIt();
                setShowPostModal(false);
            }
        },
        [user?.id]
    );

    useEffect(() => {
        mounted.current = true;
        if (!user?.id) {
            setIsReady(true);
            return () => { mounted.current = false; };
        }
        if (initialStreak != null) setIsReady(true);
        if (hasFetchedStreak.current) {
            setIsReady(true);
            return () => { mounted.current = false; };
        }
        hasFetchedStreak.current = true;

        fetchStreakData().finally(() => {
            if (mounted.current) setIsReady(true);
        });

        const emergency = setTimeout(() => {
            if (mounted.current) setIsReady(true);
        }, 4000);

        return () => {
            mounted.current = false;
            clearTimeout(emergency);
        };
    }, [user?.id, initialStreak, fetchStreakData]);

    useEffect(() => {
        const t = setTimeout(() => setIsReady(true), 4000);
        return () => clearTimeout(t);
    }, []);

    useEffect(() => {
        if (isOnline && !wasOnlineRef.current) {
            flushQueue();
            if (user?.id) {
                fetchStreakData(true);
                if (hasFetchedMessages.current) fetchMessages();
            }
        }
        wasOnlineRef.current = isOnline;
    }, [isOnline, user?.id, flushQueue, fetchStreakData, fetchMessages]);

    useEffect(() => {
        if (isOnline && user?.id) flushQueue();
    }, [isOnline, user?.id, flushQueue]);

    useEffect(() => {
        if (!isReady) return;

        // 🚫 Don't trigger on login / register / landing / any public page
        if (isBlockedRoute) return;

        // 🚫 Don't trigger if no user is signed in
        if (!hasUser) return;

        const dailyKey = `streak_welcome_shown_${todayStr()}`;

        if (!TEST_MODE_ALWAYS_SHOW_WELCOME) {
            if (safeGetItem(dailyKey) === "1") return;
            safeSetItem(dailyKey, "1");
        }

        const timer = setTimeout(() => {
            setShowWelcome(true);
            if (!hasFetchedMessages.current) {
                hasFetchedMessages.current = true;
                fetchMessages();
            }
        }, TEST_MODE_ALWAYS_SHOW_WELCOME ? 300 : 500);

        return () => clearTimeout(timer);
    }, [isReady, fetchMessages, isBlockedRoute, hasUser]);
    // If the user navigates to a public page while the modal is open,
    // close every modal so it doesn't sit on top of the login screen.
    useEffect(() => {
        if (!isBlockedRoute && hasUser) return;
        if (showWelcome) setShowWelcome(false);
        if (showCommunity) setShowCommunity(false);
        if (showPostModal) setShowPostModal(false);
        if (showReferralModal) setShowReferralModal(false);
    }, [isBlockedRoute, hasUser, showWelcome, showCommunity, showPostModal, showReferralModal]);
    const handleOpenResuscitation = useCallback(() => {
        setShowWelcome(false);
        navigate("/streak/restore");
    }, [navigate]);

    const handleCloseWelcome = useCallback(() => setShowWelcome(false), []);
    const handleOpenCommunity = useCallback(() => {
        setShowWelcome(false);
        setShowCommunity(true);
    }, []);
    const handleCloseCommunity = useCallback(() => setShowCommunity(false), []);
    const handleOpenPost = useCallback(() => {
        setShowCommunity(false);
        setShowPostModal(true);
    }, []);
    const handleClosePost = useCallback(() => setShowPostModal(false), []);

    const handleOpenReferral = useCallback(() => {
        setShowWelcome(false);
        setShowReferralModal(true);
    }, []);
    const handleCloseReferral = useCallback(() => setShowReferralModal(false), []);

    // 🚫 Never render any modal on public / auth pages or when logged out
    if (isBlockedRoute || !hasUser) return null;

    return (
        <>
            {showWelcome && (
                <StreakWelcomeModal
                    name={firstName}
                    streak={streak}
                    bestStreak={bestStreak}
                    isOnline={isOnline}
                    pendingCount={pendingCount}
                    hasReferral={!!referralCode}
                    referralStats={referralStats}
                    onClose={handleCloseWelcome}
                    onShareFeeling={handleOpenPost}
                    onViewCommunity={handleOpenCommunity}
                    onResuscitateClick={handleOpenResuscitation}
                    onOpenReferral={handleOpenReferral}
                />
            )}

            {showCommunity && (
                <CommunityFeedModal
                    messages={messages}
                    isLoading={isLoading}
                    isOnline={isOnline}
                    pendingCount={pendingCount}
                    onClose={handleCloseCommunity}
                    onLike={handleLike}
                    onShareFeeling={handleOpenPost}
                />
            )}

            {showReferralModal && (
                <ReferralShareModal
                    isOpen={showReferralModal}
                    onClose={handleCloseReferral}
                    referralCode={referralCode}
                    referralStats={referralStats}
                />
            )}

            {showPostModal && (
                <EmotionPostModal
                    isOpen={showPostModal}
                    isOnline={isOnline}
                    onClose={handleClosePost}
                    onSubmit={handlePostMessage}
                />
            )}
        </>
    );
}