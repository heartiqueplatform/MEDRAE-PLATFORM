// src/components/referral/ReferralOverlay.tsx
"use client";

import { useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { X, TrendingUp, Wallet, Users } from "lucide-react";
import { OVERLAY_COPY, type OverlayVariant } from "@/lib/referral/overlayCopy";
import { tap, tapSuccess } from "@/lib/tutor/tap";

interface Props {
    show: boolean;
    variant: OverlayVariant;
    onDismiss: () => void;
}

/** Safe haptic wrapper — never throws, silently no-ops on unsupported devices. */
function vibrate(pattern: number | number[] = 40) {
    if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
    try {
        navigator.vibrate(pattern);
    } catch {
        /* blocked by browser or no vibrator — ignore */
    }
}

export function ReferralOverlay({ show, variant, onDismiss }: Props) {
    const navigate = useNavigate();
    const copy = useMemo(() => OVERLAY_COPY[variant], [variant]);

    // Lock body scroll
    useEffect(() => {
        if (!show) return;
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = prev;
        };
    }, [show]);

    // Haptic on appear — double pulse feels like "you earned something"
    useEffect(() => {
        if (!show) return;
        vibrate([40, 30, 60]);
    }, [show]);

    const goToWallet = () => {
        tapSuccess();
        onDismiss();
        navigate("/wallet");
    };

    const goToInvite = () => {
        tapSuccess();
        onDismiss();
        navigate("/share");
    };

    return (
        <AnimatePresence>
            {show && (
                <motion.div
                    key="overlay-backdrop"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    className="fixed inset-0 z-[9999] flex items-center justify-center"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Referral opportunity"
                >
                    {/* Gold gradient backdrop */}
                    <div className="absolute inset-0 bg-gradient-to-br from-amber-500 via-orange-500 to-yellow-600">
                        <div className="pointer-events-none absolute -top-32 -right-24 h-80 w-80 rounded-full bg-yellow-300/40 blur-3xl" />
                        <div className="pointer-events-none absolute -bottom-32 -left-24 h-80 w-80 rounded-full bg-orange-300/30 blur-3xl" />
                        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.18),transparent_60%)]" />
                    </div>

                    {/* Close button */}
                    <button
                        onClick={() => {
                            tap();
                            onDismiss();
                        }}
                        className="absolute top-4 right-4 md:top-6 md:right-6 h-10 w-10 rounded-full bg-white/20 backdrop-blur flex items-center justify-center active:scale-90 transition z-20"
                        aria-label="Dismiss"
                        style={{ touchAction: "manipulation" }}
                    >
                        <X className="h-5 w-5 text-white" strokeWidth={2.5} />
                    </button>

                    {/* Content card */}
                    <motion.div
                        initial={{ y: 40, opacity: 0, scale: 0.97 }}
                        animate={{ y: 0, opacity: 1, scale: 1 }}
                        exit={{ y: 40, opacity: 0, scale: 0.97 }}
                        transition={{ duration: 0.4, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
                        className="
              relative z-10 w-full h-full text-white
              flex flex-col px-6 pt-14 pb-8 overflow-y-auto no-scrollbar
              md:h-auto md:max-h-[92vh] md:max-w-2xl md:rounded-3xl md:px-10 md:pt-10 md:pb-10
              md:shadow-2xl md:shadow-amber-900/40 md:ring-1 md:ring-white/20
              md:backdrop-blur-xl md:bg-white/10
            "
                        style={{
                            paddingTop: "max(env(safe-area-inset-top), 3.5rem)",
                            paddingBottom: "max(env(safe-area-inset-bottom), 2rem)",
                        }}
                    >
                        {/* Headline */}
                        <h1 className="text-4xl sm:text-5xl md:text-[44px] font-black leading-[1.05] tracking-tight drop-shadow-sm">
                            {copy.headline}
                        </h1>

                        {/* Sub */}
                        <p className="mt-4 text-[15px] sm:text-base font-medium text-white/90 leading-relaxed max-w-prose">
                            {copy.sub}
                        </p>

                        {/* Social proof */}
                        {copy.socialProof && (
                            <motion.div
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.25 }}
                                className="mt-5 inline-flex items-center gap-2 self-start px-3 py-1.5 rounded-full bg-amber-900/25 text-amber-50 text-[11px] font-semibold"
                            >
                                <TrendingUp className="h-3.5 w-3.5" strokeWidth={2.5} />
                                {copy.socialProof}
                            </motion.div>
                        )}

                        {/* Bullets */}
                        <ul className="mt-6 space-y-3">
                            {copy.bullets.map((text, i) => (
                                <motion.li
                                    key={i}
                                    initial={{ opacity: 0, x: -12 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    transition={{ delay: 0.15 + i * 0.08 }}
                                    className="flex items-start gap-3 rounded-2xl bg-white/15 backdrop-blur px-4 py-3"
                                >
                                    <span className="text-[13px] font-semibold leading-snug">
                                        {text}
                                    </span>
                                </motion.li>
                            ))}
                        </ul>

                        {/* CTA block */}
                        <div className="mt-auto pt-8 space-y-3 md:mt-8">
                            {/* Primary → /wallet */}
                            <button
                                onClick={goToWallet}
                                className="w-full h-14 rounded-2xl bg-amber-950 text-amber-50 text-[15px] font-black tracking-tight shadow-2xl shadow-amber-900/40 active:scale-[0.98] transition flex items-center justify-center gap-2"
                                style={{ touchAction: "manipulation" }}
                            >
                                <Wallet className="h-5 w-5" strokeWidth={2.75} />
                                View my wallet
                            </button>

                            {/* Secondary → /share */}
                            <button
                                onClick={goToInvite}
                                className="w-full h-12 rounded-2xl bg-white/20 backdrop-blur text-white text-[14px] font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition"
                                style={{ touchAction: "manipulation" }}
                            >
                                <Users className="h-4 w-4" strokeWidth={2.5} />
                                Invite more friends
                            </button>

                            {/* Tertiary → dismiss */}
                            <button
                                onClick={() => {
                                    tap();
                                    onDismiss();
                                }}
                                className="w-full h-10 rounded-2xl text-white/70 text-[12px] font-bold active:bg-white/5 transition"
                                style={{ touchAction: "manipulation" }}
                            >
                                {copy.secondaryCta}
                            </button>

                            <p className="text-center text-[10px] text-white/70 font-medium pt-1">
                                {copy.footerNote}
                            </p>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}