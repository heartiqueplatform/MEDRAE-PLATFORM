"use client";
import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useUser } from "@supabase/auth-helpers-react";
import {
    Trophy, Share2, Send, Copy, Check, ArrowLeft,
    Sparkles, Users, WifiOff, RefreshCw,
} from "lucide-react";

import { useConnectivity } from "@/context/ConnectivityContext";
import { getMyReferralCode, getMyReferralStats, buildReferralLink, type ReferralStats } from "@/lib/referrals";
import { useEffect, useRef } from "react";
import { useStreak } from "@/features/streaks";
import { StreakHero } from "@/features/streaks";
import { BackChevronButton } from "@/features/streaks";

// ─── referral cache (unchanged — different data from streak) ────
const REF_CACHE_KEY = "streak_restore_ref_cache_v1";
const REF_CACHE_TTL = 5 * 60 * 1000;

interface RefCache {
    code: string | null;
    stats: ReferralStats | null;
    ts: number;
}
function readRefCache(): RefCache | null {
    try {
        const raw = localStorage.getItem(REF_CACHE_KEY);
        if (!raw) return null;
        const p = JSON.parse(raw);
        if (!p?.ts) return null;
        return p as RefCache;
    } catch { return null; }
}
function writeRefCache(c: RefCache) {
    try { localStorage.setItem(REF_CACHE_KEY, JSON.stringify(c)); } catch { /* ignore */ }
}
function isRefFresh(c: RefCache | null): boolean {
    return !!c && Date.now() - c.ts < REF_CACHE_TTL;
}

export default function StreakRestore() {
    const user = useUser();
    const navigate = useNavigate();
    const { isOnline } = useConnectivity();

    // Streak via the shared hook (one source of truth)
    const streak = useStreak(user?.id);

    // Referral code + stats — separate cache (different data, different TTL)
    const refCached = readRefCache();
    const [code, setCode] = useState<string | null>(refCached?.code ?? null);
    const [stats, setStats] = useState<ReferralStats | null>(refCached?.stats ?? null);
    const [refLoading, setRefLoading] = useState<boolean>(() => !refCached);
    const [copied, setCopied] = useState(false);

    const mountedRef = useRef(true);
    const refInFlight = useRef(false);

    useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
    }, []);

    const refreshReferral = useCallback(async (force = false) => {
        if (!user?.id) return;
        if (refInFlight.current) return;

        const local = readRefCache();
        if (local) {
            setCode(local.code);
            setStats(local.stats);
            setRefLoading(false);
        }
        if (!force && isRefFresh(local)) {
            setRefLoading(false);
            return;
        }
        if (!isOnline) {
            setRefLoading(false);
            return;
        }

        refInFlight.current = true;
        try {
            const [c, s] = await Promise.all([
                getMyReferralCode(user.id),
                getMyReferralStats(user.id),
            ]);
            if (!mountedRef.current) return;
            setCode(c);
            setStats(s);
            writeRefCache({ code: c, stats: s, ts: Date.now() });
        } catch {
            // keep cache
        } finally {
            refInFlight.current = false;
            if (mountedRef.current) setRefLoading(false);
        }
    }, [user?.id, isOnline]);

    useEffect(() => { refreshReferral(false); }, [refreshReferral]);
    useEffect(() => {
        if (isOnline) refreshReferral(true);
    }, [isOnline, refreshReferral]);

    const shareUrl = code ? buildReferralLink(code) : "";
    const message = code
        ? `I'm one friend away from restoring my ${streak.best}-day study streak on *Medrae Nursing*.\n\nJoin with my link and we BOTH get free Premium + I get my streak back:\n${shareUrl}`
        : "";

    const onWhatsApp = useCallback(() => {
        if (!message) return;
        window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank");
    }, [message]);

    const onTelegram = useCallback(() => {
        if (!shareUrl) return;
        window.open(
            `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent("Restore my streak — join Medrae:")}`,
            "_blank"
        );
    }, [shareUrl]);

    const onCopy = useCallback(async () => {
        if (!message) return;
        try {
            await navigator.clipboard.writeText(message);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch { /* ignore */ }
    }, [message]);

    const onNative = useCallback(async () => {
        if (!message) return;
        if (navigator.share) {
            try {
                await navigator.share({ title: "Medrae", text: message, url: shareUrl });
                return;
            } catch { /* cancelled */ }
        }
        onCopy();
    }, [message, shareUrl, onCopy]);

    if (!user) return null;

    const gap = Math.max(0, streak.best - streak.current);
    const showOfflineEmpty = !streak.loading && !isOnline && streak.best === 0;
    const loading = streak.loading || refLoading;

    return (
        <div className="min-h-screen bg-transparent dark:bg-transparent">
            <div className="mx-auto max-w-2xl px-4 pb-6 md:pb-10 space-y-5 pt-2">
                {/* Restored banner */}
                {streak.restored && (
                    <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 p-3 flex items-start gap-2 animate-in fade-in slide-in-from-top-2">
                        <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                        <div>
                            <p className="text-[13px] font-bold text-emerald-800 dark:text-emerald-300">
                                Streak restored!
                            </p>
                            <p className="text-[11px] text-emerald-700/90 dark:text-emerald-400/80 leading-snug">
                                Your {streak.best}-day streak is back. Keep showing up.
                            </p>
                        </div>
                    </div>
                )}

                {showOfflineEmpty ? (
                    <div className="relative rounded-3xl bg-white dark:bg-[#161b22] p-8 text-center space-y-3">
                        {/* Back chevron top-left, inside the card */}
                        <div className="absolute top-4 left-4">
                            <BackChevronButton />
                        </div>
                        <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 dark:bg-amber-400/10 flex items-center justify-center">
                            <WifiOff className="w-6 h-6 text-amber-600 dark:text-amber-400" />
                        </div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">
                            You're offline
                        </h3>
                        <p className="text-[12px] text-slate-500 dark:text-slate-400 leading-snug max-w-[34ch] mx-auto">
                            Your streak details load once you reconnect. Try again when you have network.
                        </p>
                        <button
                            onClick={() => { streak.refresh(true); refreshReferral(true); }}
                            className="mt-2 inline-flex items-center gap-1.5 px-4 h-10 rounded-xl
                                       bg-blue-600 text-white text-[13px] font-bold
                                       active:scale-[0.98] transition-transform"
                        >
                            <RefreshCw size={13} />
                            Try again
                        </button>
                    </div>
                ) : loading ? (
                    <div className="relative rounded-3xl bg-white dark:bg-[#161b22] p-8 space-y-4
                                    shadow-sm shadow-slate-900/5 dark:shadow-black/30 animate-pulse">
                        <div className="absolute top-4 left-4">
                            <BackChevronButton />
                        </div>
                        <div className="h-16 w-16 mx-auto rounded-2xl bg-slate-200 dark:bg-[#21262d]" />
                        <div className="h-4 w-32 mx-auto rounded bg-slate-200 dark:bg-[#21262d]" />
                        <div className="h-10 w-24 mx-auto rounded bg-slate-200 dark:bg-[#21262d]" />
                        <div className="h-12 w-full rounded-2xl bg-slate-200 dark:bg-[#21262d]" />
                    </div>
                ) : (
                    <>
                        {/* HERO — universal StreakHero, with back chevron inside */}
                        <StreakHero
                            current={streak.current}
                            best={streak.best}
                            eyebrow="Restore reward"
                            showBack
                        />

                        {/* RESTORE MECHANIC */}
                        <div className="rounded-3xl bg-white dark:bg-[#161b22] p-6 md:p-7 space-y-4
                                        shadow-sm shadow-slate-900/5 dark:shadow-black/30">
                            <div className="text-center space-y-1.5">
                                <h2 className="text-lg md:text-xl font-bold text-slate-900 dark:text-white">
                                    Restore {gap} lost {gap === 1 ? "day" : "days"}
                                </h2>
                                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                                    Share your invite link with one friend. When they finish signing up, your streak
                                    jumps back to <strong className="text-slate-900 dark:text-white">{streak.best}</strong> — and you both get Premium.
                                </p>
                            </div>

                            <button
                                onClick={onWhatsApp}
                                disabled={!code}
                                className="w-full py-3.5 rounded-2xl
                                           bg-emerald-600 hover:bg-emerald-700
                                           text-white font-bold text-sm md:text-base
                                           flex items-center justify-center gap-2
                                           shadow-sm shadow-emerald-500/20
                                           active:scale-[0.98] transition-all disabled:opacity-40"
                            >
                                <Share2 size={18} />
                                Share on WhatsApp
                            </button>

                            <div className="grid grid-cols-3 gap-2">
                                <button onClick={onTelegram} disabled={!code}
                                    className="h-12 rounded-2xl bg-slate-50 dark:bg-[#21262d] text-slate-900 dark:text-white font-bold text-xs flex flex-col items-center justify-center gap-0.5 active:scale-[0.97] transition-transform disabled:opacity-40">
                                    <Send size={15} />
                                    Telegram
                                </button>
                                <button onClick={onNative} disabled={!code}
                                    className="h-12 rounded-2xl bg-slate-50 dark:bg-[#21262d] text-slate-900 dark:text-white font-bold text-xs flex flex-col items-center justify-center gap-0.5 active:scale-[0.97] transition-transform disabled:opacity-40">
                                    <Sparkles size={15} />
                                    More
                                </button>
                                <button onClick={onCopy} disabled={!code}
                                    className="h-12 rounded-2xl bg-slate-50 dark:bg-[#21262d] text-slate-900 dark:text-white font-bold text-xs flex flex-col items-center justify-center gap-0.5 active:scale-[0.97] transition-transform disabled:opacity-40">
                                    {copied ? <Check size={15} /> : <Copy size={15} />}
                                    {copied ? "Copied" : "Copy"}
                                </button>
                            </div>

                            {stats && stats.invites > 0 && (
                                <div className="rounded-2xl bg-slate-50 dark:bg-[#21262d] p-3
                                                flex items-center justify-center gap-4
                                                text-[11px] font-bold text-slate-900 dark:text-white">
                                    <span className="flex items-center gap-1.5">
                                        <Users className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                        {stats.invites} joined
                                    </span>
                                    <span className="text-slate-300 dark:text-slate-600">·</span>
                                    <span className="flex items-center gap-1.5">
                                        <Sparkles className="w-3 h-3 text-violet-600 dark:text-violet-400" />
                                        {stats.daysEarned} days earned
                                    </span>
                                </div>
                            )}

                            <p className="text-[11px] text-center text-slate-400 dark:text-slate-500 leading-relaxed pt-1">
                                Your streak restores automatically the moment your friend finishes signup. You'll get a notification.
                            </p>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}