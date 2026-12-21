/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useDrawer } from "@/contexts/DrawerContext";
import {
    Compass, Swords, Calendar, FileText, Home, MessageSquare, Play, Settings,
    TrendingUp, Users, Video, CreditCard, Bell, MessageSquareX, BookOpen,
    PenTool, Newspaper, AlertCircle, Flame, LogOut, Crown, GraduationCap,
    BarChart3, BookOpenCheck, MessageCircle, Sparkles, Headphones, ShoppingBag,
    Zap, Wallet, ShieldCheck, Briefcase,
    Brain,
} from "lucide-react";
import { useSession } from "@supabase/auth-helpers-react";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { useUserRole } from "@/context/UserRoleContext";
import { useSmartNavigate } from "@/navigation/useSmartNavigate";
import { clearProfileCache } from "@/lib/profileCache";
import { supabase } from "@/lib/supabaseClient";
import { ReferralCard } from "@/components/referral/ReferralCard";
import { useStreak } from "@/features/streaks";
import { PAGE_VARIANTS } from "./constants";
import { getAvatarUrl, preloadUserRole } from "./helpers";
import { useDrawerUser } from "./hooks/useDrawerUser";
import { useDrawerBadges } from "./hooks/useDrawerBadges";
import { DrawerHeader } from "./components/DrawerHeader";
import { DrawerUserCard } from "./components/DrawerUserCard";
import { DrawerIdentityStrip } from "./components/DrawerIdentityStrip";
import { DrawerSection } from "./components/DrawerSection";
import { DrawerLogoutDialog } from "./components/DrawerLogoutDialog";
import { DrawerFooter } from "./components/DrawerFooter";
import type { DrawerItem, DrawerSectionDef, MobileDrawerProps, UserRole } from "./types";

// tiny inline icons used in a few places
const QuizzesHeartIcon = ({ className = "h-5 w-5" }: { className?: string }) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}>
        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41 0.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
    </svg>
);
const PlayFilledIcon = ({ className = "h-5 w-5" }: { className?: string }) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className}>
        <path d="M4 2v20l18-10L4 2z" />
    </svg>
);

export function MobileDrawer({ userRole: propUserRole, isOpen, setIsOpen, onInternalNavigate }: MobileDrawerProps) {
    const { setIsOpen: setDrawerContext } = useDrawer();
    useEffect(() => { setDrawerContext?.(isOpen); }, [isOpen, setDrawerContext]);

    const navigate = useNavigate();
    const isOnline = useOnlineStatus();
    const { role: contextRole } = useUserRole();
    const session = useSession();
    const authUserId = session?.user?.id ?? null;

    const userRole = (
        propUserRole ||
        preloadUserRole(authUserId) ||
        contextRole ||
        "student"
    ) as UserRole;
    const isStudent = userRole === "student";
    const isTutor = userRole === "tutor";
    const isStaff = userRole === "staff";
    const isLearner = isStudent || isTutor;

    const { profile, role, activePlan } = useDrawerUser(authUserId, isOpen);
    const { mistakes, episodes, announcements, coins, isAdmin } = useDrawerBadges(authUserId, isOpen, isLearner);

    // ✅ Universal streak — one hook, one cache. No more local user_streak_summary fetch.
    const { current: streakCurrent, best: streakBest } = useStreak(authUserId ?? undefined);

    const [showLogoutDialog, setShowLogoutDialog] = useState(false);
    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const ignoreTapsUntil = useRef(0);
    const drawerRef = useRef<HTMLDivElement>(null);

    // Tap-feedback helper
    const tapFeedback = useCallback((type: "light" | "success" | "warning" = "light") => {
        requestAnimationFrame(() => {
            if (navigator.vibrate) {
                if (type === "success") navigator.vibrate([30, 40, 30]);
                else if (type === "warning") navigator.vibrate(100);
                else navigator.vibrate(35);
            }
        });
    }, []);

    // Ignore taps for a moment after opening + lock body scroll
    useEffect(() => {
        if (!isOpen) return;
        ignoreTapsUntil.current = Date.now() + 400;
        const original = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => { document.body.style.overflow = original; };
    }, [isOpen]);

    const smartNav = useSmartNavigate();
    const handleNavigate = useCallback((url: string) => {
        if (Date.now() < ignoreTapsUntil.current) return;
        if (url === "__open_music_player__") {
            tapFeedback("success");
            setIsOpen(false);
            const opener = (window as any).__studifyOpen;
            if (typeof opener === "function") opener("episodes");
            else requestAnimationFrame(() => (window as any).__studifyOpen?.("episodes"));
            return;
        }
        tapFeedback("light");
        onInternalNavigate?.();
        setIsOpen(false);
        smartNav(null, url);
    }, [smartNav, tapFeedback, setIsOpen, onInternalNavigate]);

    const handleLogout = useCallback(async () => {
        setIsLoggingOut(true);
        tapFeedback();
        const uid = authUserId;
        if (uid) {
            clearProfileCache(uid);
            localStorage.removeItem(`avatar_cache_${uid}`);
            localStorage.removeItem(`userProfile_ts_${uid}`);
            localStorage.removeItem(`v2_user_profile_${uid}`);
            localStorage.removeItem(`v2_user_streak_${uid}`);
            localStorage.removeItem(`userStreak_${uid}`);
        }
        localStorage.removeItem("userProfile");
        localStorage.removeItem("userStreak");
        localStorage.removeItem("readAnnouncements");
        try {
            localStorage.removeItem("medrae_dark_mode");
            document.documentElement.classList.remove("dark");
            document.documentElement.classList.add("light");
            document.documentElement.style.setProperty("--bg-color", "#ffffff");
            if (document.body) document.body.style.backgroundColor = "#ffffff";
        } catch { /* ignore */ }
        await supabase.auth.signOut();
        navigate("/login");
        setIsOpen(false);
        setShowLogoutDialog(false);
        setIsLoggingOut(false);
    }, [navigate, tapFeedback, setIsOpen, authUserId]);

    // ── NCK exam prep items (learners only) ──
    const nckExamPrepItems = useMemo<DrawerItem[]>(() => {
        if (!isLearner) return [];
        return [
            { title: "Prep Quizzes", url: "/Medrae-quizzes", icon: QuizzesHeartIcon, iconTone: "practice" },
            { title: "Last Minute", url: "/last-minute", icon: Zap, iconTone: "alert" },
            { title: "NCK Progress", url: "/progress", icon: TrendingUp, iconTone: "progress" },
            { title: "Proctorium (Dijiproctor styl) ", url: "/simulation/candidate", icon: PlayFilledIcon, iconTone: "practice" },
        ];
    }, [isLearner]);

    // ── Sections ──
    const sections = useMemo<DrawerSectionDef[]>(() => {
        const mainItems: DrawerItem[] = [
            { title: "Dashboard", url: `/dashboard/${userRole}`, icon: Home, iconTone: "neutral" },
            { title: "Workbench", url: "/workbench", icon: Briefcase, iconTone: "finance" },
        ];

        if (isLearner) {
            mainItems.push(
                { title: "Nursing Curriculum", url: "/nursing", icon: BookOpenCheck, iconTone: "learning" },
                { title: "Feed", url: "/feed", icon: Newspaper, iconTone: "content" },
                { title: " Medspite Scroll", url: "/neldes", icon: Play, iconTone: "media" },
                { title: "Clinical Challenge", url: "/challenge", icon: Swords, iconTone: "practice" },
                { title: "Mistakes", url: "/my-mistakes", icon: AlertCircle, iconTone: "alert", badge: mistakes > 0 ? mistakes : undefined },
            );
            if (streakBest > streakCurrent && streakCurrent > 0) {
                mainItems.push({
                    title: "Restore Streak", url: "/streak/restore",
                    icon: Flame, iconTone: "alert",
                    badge: `${streakBest - streakCurrent}d`,
                });
            }
        }

        mainItems.push({ title: "Survival Hub", url: "/survival-hub", icon: Compass, iconTone: "learning" });

        const sectionsArray: DrawerSectionDef[] = [
            { label: "Main", items: mainItems },
        ];

        if (isLearner) {
            const earnItems: DrawerItem[] = [
                {
                    title: "Medrae Wallet", url: "/wallet", icon: Wallet, iconTone: "finance",
                    badge: coins > 0
                        ? (coins >= 1000 ? `${(coins / 1000).toFixed(1).replace(/\.0$/, "")}k` : coins)
                        : undefined,
                },
                { title: "Create Quizzes", url: "/contribute", icon: BookOpenCheck, iconTone: "learning" },
            ];
            if (isAdmin) earnItems.push({ title: "Coin Admin", url: "/wallet/admin", icon: ShieldCheck, iconTone: "alert" });
            sectionsArray.push({ label: "Earn As You Study", items: earnItems });
        }

        sectionsArray.push({ label: "NCK Exam Prep", items: nckExamPrepItems });

        if (isTutor) {
            sectionsArray.push({
                label: "Tutor Tools",
                items: [{ title: "Student Analytics", url: "/analytics", icon: Users, iconTone: "people" }],
            });
        }

        if (isStaff) {
            sectionsArray.push({
                label: "CPD",
                items: [
                    { title: "CPD Dashboard", url: "/cpd", icon: BookOpenCheck, iconTone: "learning" },
                    { title: "CPD Catalog", url: "/cpd/catalog", icon: GraduationCap, iconTone: "learning" },
                    { title: "My CPD Progress", url: "/cpd/progress", icon: TrendingUp, iconTone: "progress" },
                    { title: "My Certificates", url: "/cpd/certificates", icon: Crown, iconTone: "premium" },
                    { title: "CPD Admin", url: "/cpd/admin", icon: PenTool, iconTone: "system" },
                ],
            });
        }

        if (isLearner) {
            sectionsArray.push({
                label: "Media",
                items: [
                    { title: "MedTube", url: "/medtube", icon: Play, iconTone: "media" },
                    { title: "Podcasts", url: "__open_music_player__", icon: Headphones, iconTone: "media", action: "open_music_player", badge: episodes > 0 ? episodes : undefined },
                ],
            });
        } else {
            sectionsArray.push({
                label: "Listen",
                items: [
                    { title: "Podcasts", url: "__open_music_player__", icon: Headphones, iconTone: "media", action: "open_music_player", badge: episodes > 0 ? episodes : undefined },
                    { title: "MedTube", url: "/medtube", icon: Play, iconTone: "media" },
                ],
            });
        }

        if (isStudent) {
            sectionsArray.push({
                label: "Institutional Exams",
                items: [
                    { title: "Candidate Exams", url: "/exam/candidate", icon: GraduationCap, iconTone: "learning" },
                    { title: "Exam Results", url: "/exam/results", icon: BarChart3, iconTone: "progress" },
                ],
            });
        }
        if (isTutor) {
            sectionsArray.push({
                label: "Institutional Exams",
                items: [
                    { title: "Tutor Exams", url: "/tutor/exams", icon: GraduationCap, iconTone: "learning" },
                    { title: "Exam Results", url: "/tutor/exams/results", icon: BarChart3, iconTone: "progress" },
                ],
            });
        }

        const learningItems: DrawerItem[] = [
            { title: "Assessment Notes", url: "/assessment-notes", icon: BookOpen, iconTone: "content" },
            { title: "Resources", url: "/resources", icon: FileText, iconTone: "content" },
        ];
        if (isLearner) learningItems.push({ title: "Clinical Assessments", url: "/assessments", icon: Brain, iconTone: "practice" });
        learningItems.push({ title: "My Classes", url: "/my-classes", icon: Calendar, iconTone: "learning" });
        sectionsArray.push({ label: "Learning", items: learningItems });

        const otherItems: DrawerItem[] = [
            { title: "NursMart", url: "/market", icon: ShoppingBag, iconTone: "finance" },
            { title: "Announcements", url: "/announcements", icon: Bell, iconTone: "alert", badge: announcements > 0 ? announcements : undefined },
        ];
        if (isLearner) otherItems.push({ title: "Help Center", url: "/help", icon: MessageCircle, iconTone: "communication" });
        otherItems.push(
            { title: "Feedback", url: "/feedback", icon: MessageSquareX, iconTone: "communication" },
            { title: "Settings", url: "/settings", icon: Settings, iconTone: "system" },
            { title: "Subscription", url: "/subscription", icon: CreditCard, iconTone: "finance" },
        );
        if (isStudent) otherItems.push({ title: "GroupPay", url: "/grouppay", icon: Users, iconTone: "practice" });
        sectionsArray.push({ label: "Other", items: otherItems });

        return sectionsArray;
    }, [userRole, isStudent, isTutor, isStaff, isLearner, nckExamPrepItems, streakCurrent, streakBest, mistakes, episodes, announcements, coins, isAdmin]);

    // ── Identity strip ──
    const identityStrip = useMemo<DrawerItem[]>(() => {
        const base: DrawerItem[] = [
            { title: "Home", url: `/dashboard/${userRole}`, icon: Home, iconTone: "neutral" },
        ];
        if (isLearner) {
            base.push(
                { title: "Quizzes", url: "/Medrae-quizzes", icon: QuizzesHeartIcon, iconTone: "practice" },
                { title: "Progress", url: "/progress", icon: TrendingUp, iconTone: "progress" },
                { title: "Feed", url: "/feed", icon: Newspaper, iconTone: "content" },
                { title: "Duel", url: "/challenge", icon: Swords, iconTone: "practice" },
            );
        }
        if (isLearner && streakBest > streakCurrent && streakCurrent > 0) {
            base.push({ title: "Restore", url: "/streak/restore", icon: Flame, iconTone: "alert" });
        }
        base.push(
            { title: "MedTube", url: "/medtube", icon: Play, iconTone: "media" },
            { title: "Podcasts", url: "__open_music_player__", icon: Headphones, iconTone: "media" },
            { title: "Classes", url: "/live-classes", icon: Video, iconTone: "learning" },
            { title: "Market", url: "/market", icon: ShoppingBag, iconTone: "finance" },
        );
        if (userRole === "student") {
            base.push(
                { title: "Exams", url: "/exam/candidate", icon: GraduationCap, iconTone: "learning" },
                { title: "Results", url: "/exam/results", icon: BarChart3, iconTone: "progress" },
            );
        } else if (userRole === "tutor") {
            base.push(
                { title: "Exams", url: "/tutor/exams", icon: GraduationCap, iconTone: "learning" },
                { title: "Results", url: "/tutor/exams/:paper_id/results", icon: BarChart3, iconTone: "progress" },
            );
        }
        if (isStaff) {
            base.push(
                { title: "CPD", url: "/cpd", icon: BookOpenCheck, iconTone: "learning" },
                { title: "Catalog", url: "/cpd/catalog", icon: GraduationCap, iconTone: "learning" },
                { title: "Certs", url: "/cpd/certificates", icon: Crown, iconTone: "premium" },
            );
        }
        if (activePlan) {
            base.push({ title: "My Plan", url: "/subscription", icon: Crown, iconTone: "premium", highlight: "premium" });
        } else {
            base.push({ title: "Upgrade", url: "/subscription", icon: Sparkles, iconTone: "learning", highlight: "upgrade" });
        }
        return base;
    }, [userRole, isLearner, isStaff, activePlan, streakCurrent, streakBest]);

    const avatarUrl = getAvatarUrl(profile.avatar_url, authUserId);

    return (
        <>
            <AnimatePresence>
                {isOpen && (
                    <>
                        <div
                            onClick={() => {
                                if (Date.now() < ignoreTapsUntil.current) return;
                                setIsOpen(false);
                            }}
                            className="fixed inset-0 z-[9999] bg-white/70 dark:bg-black/60 md:hidden"
                        />
                        <motion.div
                            ref={drawerRef}
                            variants={PAGE_VARIANTS}
                            initial="hidden"
                            animate="visible"
                            exit="hidden"
                            className="fixed inset-0 z-[99999] md:hidden flex flex-col bg-white dark:bg-[#0d1117]"
                            style={{ willChange: "transform", backfaceVisibility: "hidden" }}
                            data-drawer-root="true"
                        >
                            <DrawerHeader
                                onClose={() => {
                                    if (Date.now() < ignoreTapsUntil.current) return;
                                    tapFeedback();
                                    setIsOpen(false);
                                }}
                            />

                            <div className="flex-1 overflow-y-auto overscroll-contain custom-scrollbar px-3.5 pb-10 pt-4 bg-white dark:bg-[#0d1117]">
                                <motion.div initial={false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease: "easeOut" }} className="space-y-5">
                                    <DrawerUserCard
                                        profile={{ ...profile, email: profile.email || session?.user?.email || "" }}
                                        avatarUrl={avatarUrl}
                                        streakCurrent={streakCurrent}
                                        isOnline={isOnline}
                                        activePlan={activePlan}
                                        onClick={() => handleNavigate("/profile")}
                                    />

                                    <DrawerIdentityStrip items={identityStrip} onNavigate={handleNavigate} />

                                    {isLearner && <ReferralCard onNavigate={() => setIsOpen(false)} />}

                                    <div className="space-y-4">
                                        {sections.map((section, idx) => section.items.length > 0 && (
                                            <DrawerSection key={idx} section={section} onNavigate={handleNavigate} />
                                        ))}
                                    </div>

                                    <button
                                        onClick={() => setShowLogoutDialog(true)}
                                        disabled={isLoggingOut}
                                        className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl transition-all bg-red-50 dark:bg-[#2d1418] text-red-600 dark:text-[#f85149] active:scale-[0.98] disabled:opacity-50"
                                        style={{ touchAction: "manipulation" }}
                                    >
                                        {isLoggingOut
                                            ? <div className="h-4 w-4 animate-spin rounded-full border-2 border-red-500 dark:border-[#f85149] border-t-transparent" />
                                            : <LogOut className="h-4 w-4" />}
                                        <span className="text-[13px] font-semibold">
                                            {isLoggingOut ? "Signing out..." : "Sign out"}
                                        </span>
                                    </button>

                                    <DrawerFooter onNavigate={() => setIsOpen(false)} />
                                </motion.div>
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>

            <DrawerLogoutDialog
                open={showLogoutDialog}
                isLoggingOut={isLoggingOut}
                onCancel={() => {
                    if (isLoggingOut) return;
                    tapFeedback();
                    setShowLogoutDialog(false);
                }}
                onConfirm={() => { tapFeedback("warning"); handleLogout(); }}
            />
        </>
    );
}