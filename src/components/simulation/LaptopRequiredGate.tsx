// src/components/simulation/LaptopRequiredGate.tsx
"use client";

import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
    Monitor,
    Smartphone,
    ShieldCheck,
    ChevronLeft,
    Sparkles,
    Mic,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

// ── Lottie — lazy so it never blocks the gate from painting ─────────
const LaptopLottie = lazy(() => import("./lottie/LaptopRequiredLottie"));

export interface LaptopRequiredGateProps {
    paperTitle?: string;
    onContinueLite?: () => void;
    backTo?: string;
}

export function LaptopRequiredGate({
    paperTitle,
    onContinueLite,
    backTo = "/dashboard",
}: LaptopRequiredGateProps) {
    const navigate = useNavigate();

    const [isWideEnough, setIsWideEnough] = useState(
        typeof window !== "undefined" ? window.innerWidth >= 1000 : false,
    );
    useEffect(() => {
        const check = () => setIsWideEnough(window.innerWidth >= 1000);
        window.addEventListener("resize", check);
        return () => window.removeEventListener("resize", check);
    }, []);

    // Lock body scroll while the overlay is mounted
    useEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = prev;
        };
    }, []);

    const canUseLite = useMemo(() => typeof window !== "undefined", []);

    /* 🎯 Role-aware back — same as CandidateInfo */
    const handleBack = () => {
        // Try the passed-in backTo first if it's a real dashboard route
        if (backTo && backTo !== "/dashboard") {
            navigate(backTo, { replace: true });
            return;
        }
        // Otherwise try to find the role from cached profile
        let role = "";
        try {
            const cachedProfile = JSON.parse(
                localStorage.getItem("app_user_profile_cache") || "{}",
            );
            role = cachedProfile?.data?.role?.toLowerCase?.() ?? "";
        } catch {
            /* ignore */
        }
        if (role === "tutor") {
            navigate("/dashboard/tutor", { replace: true });
        } else if (role === "staff") {
            navigate("/dashboard/staff", { replace: true });
        } else {
            navigate("/dashboard/student", { replace: true });
        }
    };

    return (
        <div className="fixed inset-0 z-[9999999] w-full h-[100dvh] bg-background text-foreground flex flex-col overflow-hidden overflow-x-hidden">
            {/* Back — borderless, shadowless */}
            <header className="flex-shrink-0 w-full flex items-center gap-2 px-3 sm:px-6 py-3 safe-top">
                <button
                    onClick={handleBack}
                    className="flex items-center gap-1.5 h-9 pl-2 pr-3 rounded-full
                     bg-muted text-foreground text-[13px] font-medium
                     active:scale-[0.97] transition-all border-0"
                >
                    <ChevronLeft className="w-4 h-4" />
                    Back
                </button>
            </header>

            {/* Main — centered, scrollable on tiny screens */}
            <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden no-scrollbar px-4 pb-10">
                <div className="w-full max-w-md mx-auto pt-2">
                    {/* Lottie hero — capped to viewport so it never bleeds on small phones */}
                    <div className="relative mx-auto w-40 h-40 sm:w-56 sm:h-56 max-w-[70vw]">
                        <Suspense fallback={<LottieFallback />}>
                            <LaptopLottie />
                        </Suspense>
                    </div>

                    {/* Title */}
                    <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.05 }}
                        className="text-center mt-2"
                    >
                        <div className="inline-flex items-center gap-1.5 rounded-full
                            bg-amber-50 dark:bg-amber-950/40
                            text-amber-700 dark:text-amber-300
                            text-[10px] font-bold uppercase tracking-wider
                            px-2.5 py-1 mb-3">
                            <ShieldCheck className="w-3 h-3" />
                            Proctoring requires a laptop
                        </div>
                        <h1 className="text-[22px] font-bold text-foreground leading-tight">
                            This assessment runs on a laptop or desktop
                        </h1>
                        <p className="mt-2 text-[13px] text-muted-foreground leading-relaxed">
                            {paperTitle
                                ? `"${paperTitle}" needs a full-size screen, camera, and microphone so we can protect exam integrity for you and everyone else taking it.`
                                : "The full-size interface, camera, and microphone are required so we can protect exam integrity for you and everyone else taking it."}
                        </p>
                    </motion.div>

                    {/* What you need — borderless cards */}
                    <motion.ul
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.1 }}
                        className="mt-5 grid grid-cols-1 gap-2"
                    >
                        {[
                            ["A laptop or desktop (screen ≥ 1000 px)", Monitor],
                            ["Camera access for identity checks", Sparkles],
                            ["Microphone for ambient monitoring", Mic],   // 👈 fixed: was Mail
                        ].map(([label, Icon]: any) => (
                            <li
                                key={label}
                                className="flex items-center gap-2.5 rounded-2xl
                           bg-white dark:bg-muted/30
                           px-3 py-2.5"
                            >
                                <span className="h-7 w-7 shrink-0 rounded-xl
                                 bg-blue-50 dark:bg-blue-950/40
                                 text-blue-600 dark:text-blue-400
                                 flex items-center justify-center">
                                    <Icon className="w-3.5 h-3.5" />
                                </span>
                                <span className="text-[12.5px] text-slate-700 dark:text-slate-300 leading-snug">
                                    {label}
                                </span>
                            </li>
                        ))}
                    </motion.ul>

                    {/* Divider */}
                    <div className="flex items-center gap-3 my-5">
                        <span className="h-px flex-1 bg-border" />
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            or
                        </span>
                        <span className="h-px flex-1 bg-border" />
                    </div>

                    {/* Continue in lite mode — borderless */}
                    {canUseLite && (
                        <motion.button
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.2 }}
                            onClick={onContinueLite}
                            className="w-full flex items-center justify-between gap-3
                         rounded-2xl px-4 py-3.5
                         bg-white dark:bg-muted/30
                         active:scale-[0.99] transition-all text-left border-0"
                        >
                            <div className="min-w-0">
                                <p className="text-[13px] font-semibold text-foreground">
                                    Continue in Lite mode
                                </p>
                                <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                                    Smaller interface, no live camera check.
                                    Best-effort results still recorded.
                                </p>
                            </div>
                            <Smartphone className="w-4 h-4 shrink-0 text-muted-foreground" />
                        </motion.button>
                    )}

                    {/* Resize hint */}
                    {!isWideEnough && (
                        <p className="text-[11px] text-muted-foreground text-center mt-4">
                            Rotated a tablet into landscape and it's wide enough? The
                            page updates automatically no refresh needed.
                        </p>
                    )}
                </div>
            </main>
        </div>
    );
}

function LottieFallback() {
    return (
        <div className="w-full h-full flex items-center justify-center">
            <Monitor className="w-16 h-16 text-muted-foreground animate-pulse" />
        </div>
    );
}