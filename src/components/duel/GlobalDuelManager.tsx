"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { Send, Zap } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { useSession } from "@supabase/auth-helpers-react";
import { playSound } from "@/lib/soundManager";
import { Button } from "@/components/ui/button";
import { useNavigate, useLocation } from "react-router-dom";
import { useUserRole } from "@/context/UserRoleContext";
import { CenteredModal } from "@/components/ui/CenteredModal";
import DuelLottie from "@/components/lottie/DuelLottie";

/* ── Constants ── */
const DAILY_LIMIT = 3;
const PROMO_STORAGE_KEY = "medrae_nd_promo_stats";
const INITIAL_DELAY = 5 * 60 * 1000;
const RECURRING_DELAY = 30 * 60 * 1000;

/** ⚡ TEST MODE — show promo 1.2s after mount, ignore daily limit.
 *  Also bypasses the role gate for the PROMO only (never for duels). */
const TEST_MODE_SHOW_ON_REFRESH = false;

/* ── Duel Overlay ── */
function DuelOverlay({
    duel,
    onAccept,
    onIgnore,
}: {
    duel: any;
    onAccept: () => void;
    onIgnore: () => void;
}) {
    return (
        <CenteredModal
            open
            onClose={onIgnore}
            hideHeader
            maxHeight="88vh"
            maxWidthClass="max-w-md"
        >
            <div className="flex flex-col items-center text-center px-6 pt-2 pb-6">
                {/* Lottie hero */}
                <div className="w-48 h-48 -mt-2 mb-1">
                    <DuelLottie />
                </div>

                <div className="inline-flex items-center gap-1.5 bg-blue-600/10 dark:bg-blue-500/10
                                px-3 py-1 rounded-full mb-3">
                    <span className="relative flex h-1.5 w-1.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-500 opacity-75" />
                        <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-blue-500" />
                    </span>
                    <span className="text-[10px] font-bold tracking-wider uppercase text-blue-600 dark:text-blue-400">
                        Challenge Invitation
                    </span>
                </div>

                <h2 className="text-2xl font-bold text-slate-900 dark:text-white leading-tight">
                    You've Been Challenged
                </h2>
                <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-2 max-w-xs leading-relaxed">
                    <span className="font-bold text-slate-900 dark:text-white">
                        {duel.sender?.name || "A peer"}
                    </span>{" "}
                    has invited you to a head-to-head clinical challenge.
                </p>

                <div className="mt-6 flex flex-col sm:flex-row gap-3 w-full">
                    <Button
                        variant="outline"
                        onClick={onIgnore}
                        className="flex-1 h-11 rounded-xl border-0 shadow-0"
                    >
                        Not Now
                    </Button>
                    <Button
                        onClick={onAccept}
                        className="flex-1 h-11 rounded-xl bg-blue-600 hover:bg-blue-500
                                   text-white font-bold"
                    >
                        Accept Challenge
                    </Button>
                </div>
            </div>
        </CenteredModal>
    );
}

/* ── Promo Overlay ── */
function PromoOverlay({
    onClose,
    onChallenge,
}: {
    onClose: () => void;
    onChallenge: () => void;
}) {
    return (
        <CenteredModal
            open
            onClose={onClose}
            hideHeader
            maxHeight="88vh"
            maxWidthClass="max-w-md"
        >
            <div className="flex flex-col items-center text-center px-6 pt-2 pb-6">
                {/* Lottie hero */}
                <div className="w-48 h-48 -mt-2 mb-1">
                    <DuelLottie />
                </div>

                <div className="inline-flex items-center gap-1.5 bg-indigo-600/10 dark:bg-indigo-500/10
                                px-3 py-1 rounded-full mb-3">
                    <Zap className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                    <span className="text-[10px] font-bold tracking-wider uppercase text-indigo-600 dark:text-indigo-400">
                        Peer Challenge
                    </span>
                </div>

                <h2 className="text-2xl font-bold text-slate-900 dark:text-white leading-tight">
                    Mastery Is Better Shared.
                </h2>
                <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-2 max-w-xs leading-relaxed">
                    Invite a peer to a clinical challenge and sharpen your
                    reasoning together one challenge at a time.
                </p>

                <div className="bg-indigo-50 dark:bg-indigo-500/10 rounded-xl w-full
                                mt-5 mb-4 p-3.5 flex items-center gap-3">
                    <div className="h-9 w-9 rounded-full bg-indigo-600 flex items-center justify-center
                                    text-white font-bold shrink-0 text-[11px]">
                        VS
                    </div>
                    <div className="text-left min-w-0">
                        <p className="text-[10px] text-indigo-600 dark:text-indigo-400 tracking-tighter">
                            Community Challenge
                        </p>
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            Go head-to-head with your cohort
                        </p>
                    </div>
                </div>

                <Button
                    onClick={onChallenge}
                    className="w-full h-12 rounded-xl bg-indigo-600 hover:bg-indigo-700
                               text-white text-[15px] font-bold group
                               active:scale-95 transition-all"
                >
                    Start a Challenge
                    <Send size={16} className="ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>

                <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 tracking-widest mt-4">
                    Learn faster, together
                </p>
            </div>
        </CenteredModal>
    );
}

/* ── Manager ── */
export function GlobalDuelManager() {
    const session = useSession();
    const user = session?.user;
    const navigate = useNavigate();
    const location = useLocation();
    const { role } = useUserRole();

    const [incomingDuel, setIncomingDuel] = useState<any>(null);
    const [showPromo, setShowPromo] = useState(false);

    const timersRef = useRef<{ initial?: NodeJS.Timeout; recurring?: NodeJS.Timeout }>({});

    /* ── Incoming duel check ── */
    const checkIncomingDuels = useCallback(async () => {
        if (!user || role !== "student") return;
        try {
            const { data } = await supabase
                .from("challenges")
                .select(`*, sender:from_user_id (name, avatar_url)`)
                .eq("to_user_id", user.id)
                .eq("status", "pending")
                .order("created_at", { ascending: false })
                .limit(1);

            if (data && data.length > 0) {
                const duel = data[0];
                const seenKey = `seen_duel_popup_${duel.id}`;
                if (!sessionStorage.getItem(seenKey)) {
                    setIncomingDuel(duel);
                    playSound("medrae");
                    navigator.vibrate?.([100, 50, 100]);
                    sessionStorage.setItem(seenKey, "true");
                }
            }
        } catch (err) {
            console.error("Duel check failed:", err);
        }
    }, [user, role]);

    useEffect(() => {
        if (role !== "student") return;
        checkIncomingDuels();
        window.addEventListener("focus", checkIncomingDuels);
        return () => window.removeEventListener("focus", checkIncomingDuels);
    }, [checkIncomingDuels, role]);

    /* ── Smart promo timing ── */
    useEffect(() => {
        const allowPromo = TEST_MODE_SHOW_ON_REFRESH || role === "student";
        if (!allowPromo) return;

        const isDashboard =
            location.pathname.includes("dashboard") || location.pathname === "/";
        if (!user || !isDashboard) {
            clearTimeout(timersRef.current.initial);
            clearInterval(timersRef.current.recurring);
            return;
        }

        const triggerPromo = () => {
            const today = new Date().toISOString().split("T")[0];
            const statsRaw = localStorage.getItem(PROMO_STORAGE_KEY);
            let stats = statsRaw ? JSON.parse(statsRaw) : { date: today, count: 0 };
            if (stats.date !== today) stats = { date: today, count: 0 };

            if (
                (TEST_MODE_SHOW_ON_REFRESH || stats.count < DAILY_LIMIT) &&
                !incomingDuel
            ) {
                setShowPromo(true);
                playSound("medrae");

                if (!TEST_MODE_SHOW_ON_REFRESH) {
                    stats.count += 1;
                    localStorage.setItem(PROMO_STORAGE_KEY, JSON.stringify(stats));
                }
            }
        };

        if (TEST_MODE_SHOW_ON_REFRESH) {
            timersRef.current.initial = setTimeout(triggerPromo, 1200);
        } else {
            timersRef.current.initial = setTimeout(() => {
                triggerPromo();
                timersRef.current.recurring = setInterval(triggerPromo, RECURRING_DELAY);
            }, INITIAL_DELAY);
        }

        return () => {
            clearTimeout(timersRef.current.initial);
            clearInterval(timersRef.current.recurring);
        };
    }, [user, location.pathname, incomingDuel, role]);

    const handleAccept = () => {
        setIncomingDuel(null);
        navigate("/challenge");
    };

    /* ── Hard guards (after all hooks) ── */
    if (incomingDuel && (role !== "student" || !user)) return null;
    if (!user) return null;
    if (role !== "student" && !TEST_MODE_SHOW_ON_REFRESH) return null;

    return (
        <>
            {incomingDuel && (
                <DuelOverlay
                    duel={incomingDuel}
                    onAccept={handleAccept}
                    onIgnore={() => setIncomingDuel(null)}
                />
            )}
            {showPromo && !incomingDuel && (
                <PromoOverlay
                    onClose={() => setShowPromo(false)}
                    onChallenge={() => {
                        setShowPromo(false);
                        navigate("/challenge");
                    }}
                />
            )}
        </>
    );
}