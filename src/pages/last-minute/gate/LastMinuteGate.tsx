// src/pages/last-minute/gate/LastMinuteGate.tsx
//
// The gate/purchase page — orchestrator.
// All data loading is in useGateData; all UI is in GatePaperContent.
// Preserves every bit of behaviour from the original LastMinuteGate.tsx.

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useParams } from "react-router-dom";
import { ChevronLeft, Lock, AlertCircle, BookOpen, PartyPopper } from "lucide-react";
import confetti from "canvas-confetti";
import { supabase } from "@/lib/supabaseClient";
import { useUser } from "@supabase/auth-helpers-react";
import { useHomeRoute } from "@/hooks/useHomeRoute";
import { useConnectivity } from "@/context/ConnectivityContext";
import { playSound } from "@/lib/soundManager";
import { UserProfileModal } from "@/components/UserProfileModal";

import { useGateData } from "./useGateData";
import { GatePaperContent } from "./GatePaperContent";
import { bustAccessFreshness, bustProfileFreshness } from "./gateCache";
import type { Access } from "./gateTypes";

// ── Confetti — preserved verbatim ────────────────────────────
function fireConfetti() {
    confetti({
        particleCount: 40,
        spread: 70,
        startVelocity: 28,
        gravity: 0.9,
        scalar: 0.85,
        ticks: 120,
        origin: { x: 0.5, y: 0.35 },
        colors: ["#10B981", "#34D399", "#FCD34D"],
        disableForReducedMotion: true,
        zIndex: 2147483647,
    });
}

// ── SuccessOverlay — preserved ───────────────────────────────
function SuccessOverlay({
    title,
    subtitle,
    onContinue,
    autoContinueMs = 1600,
}: {
    title: string;
    subtitle: string;
    onContinue: () => void;
    autoContinueMs?: number;
}) {
    useEffect(() => {
        const t = window.setTimeout(onContinue, autoContinueMs);
        return () => window.clearTimeout(t);
    }, [onContinue, autoContinueMs]);

    return createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-[fadeIn_180ms_ease-out]">
            <div className="w-full max-w-sm rounded-3xl bg-card overflow-hidden shadow-2xl animate-[popIn_260ms_cubic-bezier(0.34,1.56,0.64,1)]">
                <div className="h-1 w-full bg-gradient-to-r from-emerald-500 to-cyan-400" />
                <div className="p-6 text-center space-y-4">
                    <div className="mx-auto w-14 h-14 rounded-full bg-emerald-500/15 flex items-center justify-center">
                        <PartyPopper className="h-7 w-7 text-emerald-500" />
                    </div>
                    <div>
                        <h3 className="text-lg font-bold">{title}</h3>
                        <p className="text-sm text-muted-foreground mt-1 leading-relaxed">{subtitle}</p>
                    </div>
                    <button
                        onClick={onContinue}
                        className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold active:scale-[0.99] transition-all flex items-center justify-center gap-2"
                    >
                        <BookOpen className="h-4 w-4" />
                        Continue
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
}

export default function LastMinuteGate() {
    const { slug } = useParams<{ slug: string }>();
    const navigate = useNavigate();
    const home = useHomeRoute();
    const user = useUser();
    const { isOnline } = useConnectivity();

    const gate = useGateData(slug, user?.id, isOnline);

    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
    const [showSuccess, setShowSuccess] = useState<{ title: string; subtitle: string } | null>(null);
    const [creatorProfileOpen, setCreatorProfileOpen] = useState(false);

    const pollRef = useRef<number | null>(null);
    const stopPolling = useCallback(() => {
        if (pollRef.current !== null) {
            window.clearInterval(pollRef.current);
            pollRef.current = null;
        }
    }, []);

    useEffect(() => () => stopPolling(), [stopPolling]);

    // Preload cover image so it never pops in late
    useEffect(() => {
        if (!gate.paper?.cover_image_url) return;
        const img = new Image();
        img.src = gate.paper.cover_image_url;
    }, [gate.paper?.cover_image_url]);

    // ── Payment confirmed ─────────────────────────────────
    const handlePaymentConfirmed = useCallback(
        (kind: "mpesa" | "token") => {
            if (!gate.paper || !user?.id) return;
            stopPolling();
            setBusy(false);
            fireConfetti();
            setShowSuccess({
                title: kind === "mpesa" ? "Payment received" : "Tokens redeemed",
                subtitle: `"${gate.paper.title}" is now yours. Opening it…`,
            });

            // Refresh tokens quietly — bust the profile cache
            bustProfileFreshness(user.id);
            bustAccessFreshness(user.id, gate.paper.id);

            supabase.from("profiles").select("tokens").eq("user_id", user.id).maybeSingle()
                .then(({ data }) => data && gate.setTokens(data.tokens ?? 0));

            // Fresh access state
            gate.checkAccess(user.id, gate.paper.id).then((a) => a && gate.setAccess(a));
        },
        [gate, user, stopPolling]
    );

    // ── Poll for access after STK ─────────────────────────
    const startPolling = useCallback(
        (userId: string, paperId: string) => {
            stopPolling();
            const startedAt = Date.now();
            pollRef.current = window.setInterval(async () => {
                const a = await gate.checkAccess(userId, paperId);
                if (a) {
                    handlePaymentConfirmed("mpesa");
                    return;
                }
                if (Date.now() - startedAt > 180_000) {
                    stopPolling();
                    setBusy(false);
                    setMsg({
                        kind: "err",
                        text: "We haven't received the M-Pesa confirmation yet. If you were charged, wait 30s and pull to refresh.",
                    });
                }
            }, 2500);
        },
        [handlePaymentConfirmed, stopPolling, gate]
    );

    // ── Pay ───────────────────────────────────────────────
    const handlePay = async () => {
        if (!gate.paper || !user) return;

        if (!isOnline) {
            setMsg({ kind: "err", text: "You're offline — reconnect to pay." });
            return;
        }

        let clean = gate.phone.replace(/\D/g, "");
        if (clean.startsWith("0")) clean = "254" + clean.slice(1);
        else if (!clean.startsWith("254")) clean = "254" + clean;
        if (clean.length !== 12) {
            setMsg({ kind: "err", text: "Enter a valid M-Pesa number, e.g. 0712 345 678" });
            return;
        }

        setBusy(true);
        setMsg(null);
        playSound("tap");
        if (navigator.vibrate) navigator.vibrate(20);

        const safety = window.setTimeout(() => {
            setBusy(false);
            setMsg({ kind: "err", text: "Payment timed out. Check your connection and try again." });
        }, 25_000);

        try {
            const res = await fetch(
                `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/last-minute-stk`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
                    },
                    body: JSON.stringify({ phone: clean, userId: user.id, paper_id: gate.paper.id }),
                }
            );
            const data = await res.json();
            window.clearTimeout(safety);
            if (!res.ok) throw new Error(data?.error || "Payment could not start");

            setMsg({
                kind: "ok",
                text: `Enter your M-Pesa PIN on ${clean}. This page unlocks the moment it's confirmed.`,
            });
            startPolling(user.id, gate.paper.id);
        } catch (err: any) {
            window.clearTimeout(safety);
            setBusy(false);
            setMsg({ kind: "err", text: err.message || "Payment could not start" });
        }
    };

    // ── Redeem tokens ─────────────────────────────────────
    const handleRedeemTokens = async () => {
        if (!gate.paper || !user) return;

        if (!isOnline) {
            setMsg({ kind: "err", text: "You're offline — reconnect to redeem tokens." });
            return;
        }

        setBusy(true);
        setMsg(null);
        playSound("tap");
        if (navigator.vibrate) navigator.vibrate(20);

        try {
            const { error } = await supabase.rpc("lm_redeem_with_tokens", { p_paper_id: gate.paper.id });
            if (error) throw error;

            const a = await gate.checkAccess(user.id, gate.paper.id);
            if (a) {
                gate.setAccess(a);
                gate.setTokens((t) => Math.max(0, t - gate.paper!.token_cost));
                handlePaymentConfirmed("token");
            } else {
                setBusy(false);
                setMsg({
                    kind: "err",
                    text: "Tokens were deducted but access didn't activate. Contact support — your tokens will be refunded.",
                });
            }
        } catch (err: any) {
            setBusy(false);
            setMsg({ kind: "err", text: err.message || "Could not redeem tokens" });
        }
    };

    // ── Engagement ────────────────────────────────────────
    const toggleBookmark = async () => {
        if (!gate.paper) return;
        const next = !gate.bookmarked;
        gate.updateUserState({ bookmarked: next });
        gate.updatePaper({
            bookmarks_count: Math.max(0, gate.paper.bookmarks_count + (next ? 1 : -1)),
        });
        playSound("tap");
        if (navigator.vibrate) navigator.vibrate(30);

        if (!isOnline) return; // offline → optimistic only
        await supabase.rpc("lm_toggle_bookmark", { p_paper_id: gate.paper.id });
    };

    const rate = async (n: number) => {
        if (!gate.paper || gate.myRating === n) return;
        gate.updateUserState({ rating: n });
        playSound("tap");
        if (navigator.vibrate) navigator.vibrate(20);

        if (!isOnline) return;
        await supabase.rpc("lm_rate_paper", { p_paper_id: gate.paper.id, p_rating: n });
        const { data: refreshed } = await supabase
            .from("lm_papers")
            .select("rating_avg,rating_count")
            .eq("id", gate.paper.id)
            .maybeSingle();
        if (refreshed) {
            gate.updatePaper({
                rating_avg: refreshed.rating_avg ?? 0,
                rating_count: refreshed.rating_count ?? 0,
            });
        }
    };

    const share = async () => {
        if (!gate.paper) return;
        const url = `${window.location.origin}/last-minute/${gate.paper.slug}`;
        try {
            if (navigator.share) await navigator.share({ title: gate.paper.title, url });
            else await navigator.clipboard.writeText(url);
            if (!isOnline) return;
            await supabase.rpc("lm_record_share", { p_paper_id: gate.paper.id });
            gate.updatePaper({ shares_count: gate.paper.shares_count + 1 });
        } catch { /* cancelled */ }
    };

    const openReader = () => {
        if (!gate.paper) return;
        playSound("start");
        if (navigator.vibrate) navigator.vibrate(50);
        navigate(`/last-minute/${gate.paper.slug}/read`, { replace: true });
    };

    // ── Render ────────────────────────────────────────────
    return (
        <div className="fixed inset-0 flex flex-col bg-background overflow-hidden">
            {showSuccess && (
                <SuccessOverlay
                    title={showSuccess.title}
                    subtitle={showSuccess.subtitle}
                    autoContinueMs={1100}
                    onContinue={() => {
                        setShowSuccess(null);
                        openReader();
                    }}
                />
            )}

            {/* HEADER */}
            <header className="flex-shrink-0 w-full flex items-center gap-3 px-3 sm:px-6 py-2.5 sm:py-3
                border-b border-gray-100 dark:border-gray-800
                bg-background/95 backdrop-blur-md supports-[backdrop-filter]:bg-background/80
                z-30 safe-top">
                <button
                    onClick={() => { playSound("tap"); navigate(-1); }}
                    aria-label="Back"
                    className="flex items-center justify-center h-10 w-10 rounded-full
                        bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700
                        active:scale-95 transition-all touch-manipulation shrink-0"
                >
                    <ChevronLeft className="w-5 h-5" />
                </button>
                <div className="min-w-0 flex-1">
                    <h1 className="text-base sm:text-lg font-bold tracking-tight text-gray-900 dark:text-white truncate">
                        {gate.loading ? "Loading…" : gate.paper?.title || "Last Minute"}
                    </h1>
                    <p className="text-[11px] text-muted-foreground truncate">
                        {gate.paper?.exam_board || "General"} · Last Minute
                    </p>
                </div>
                {gate.paper?.access_type === "paid" && !gate.access?.has_subscription && (
                    <div className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg bg-gray-100 dark:bg-gray-800">
                        <Lock className="h-3 w-3 text-muted-foreground" />
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            Pay
                        </span>
                    </div>
                )}
            </header>

            {/* BODY */}
            <main className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                <div className="w-full sm:max-w-2xl sm:mx-auto px-0 sm:px-6 py-0 sm:py-6 pb-24">
                    {gate.loading ? (
                        <div className="space-y-3">
                            <div className="h-56 bg-muted/50 animate-pulse" />
                            <div className="px-4 sm:px-0 pt-4 space-y-3">
                                <div className="h-4 w-20 bg-muted/50 animate-pulse" />
                                <div className="h-6 w-3/4 bg-muted/50 animate-pulse" />
                                <div className="h-4 w-full bg-muted/50 animate-pulse" />
                            </div>
                        </div>
                    ) : !gate.paper ? (
                        <div className="p-10 text-center">
                            <AlertCircle className="h-10 w-10 text-muted-foreground/50 mx-auto mb-3" />
                            <p className="text-sm text-muted-foreground">Paper not found.</p>
                        </div>
                    ) : (
                        <GatePaperContent
                            paper={gate.paper}
                            creator={gate.creator}
                            access={gate.access}
                            bookmarked={gate.bookmarked}
                            myRating={gate.myRating}
                            tokens={gate.tokens}
                            phone={gate.phone}
                            busy={busy}
                            msg={msg}
                            onPhoneChange={gate.setPhone}
                            onPay={handlePay}
                            onRedeemTokens={handleRedeemTokens}
                            onToggleBookmark={toggleBookmark}
                            onRate={rate}
                            onShare={share}
                            onOpenReader={openReader}
                            onOpenCreator={() => {
                                playSound("tap");
                                if (navigator.vibrate) navigator.vibrate(15);
                                setCreatorProfileOpen(true);
                            }}
                        />
                    )}
                </div>
            </main>

            {creatorProfileOpen && gate.paper?.created_by && (
                <UserProfileModal
                    open={creatorProfileOpen}
                    userId={gate.paper.created_by}
                    onClose={() => setCreatorProfileOpen(false)}
                />
            )}
        </div>
    );
}