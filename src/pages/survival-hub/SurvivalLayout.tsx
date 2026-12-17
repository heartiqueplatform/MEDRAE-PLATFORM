// src/pages/survival-hub/SurvivalLayout.tsx
import { memo, useEffect, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import {
    MapPin,
    Home,
    Hospital,
    Briefcase,
    Users,
    ChevronLeft,
    Menu,
    X,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { playSound } from "@/lib/soundManager";
import { haptic } from "@/lib/haptics";
import { useHomeRoute } from "@/hooks/useHomeRoute";

const tap = () => {
    try {
        playSound("ui-tap");
    } catch {
        /* sound is best-effort */
    }
    haptic(12);
};

const RAIL_WIDTH = 68;

type NavItem = {
    key: string;
    label: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
};

const NAV: NavItem[] = [
    { key: "home", label: "Overview", href: "/survival-hub", icon: MapPin },
    {
        key: "exam-centers",
        label: "Exam centers",
        href: "/survival-hub/exam-centers",
        icon: MapPin,
    },
    {
        key: "housing",
        label: "Student housing",
        href: "/survival-hub/housing",
        icon: Home,
    },
    {
        key: "hospitals",
        label: "Nearby hospitals",
        href: "/survival-hub/hospitals",
        icon: Hospital,
    },
    {
        key: "placements",
        label: "Placements",
        href: "/survival-hub/placements",
        icon: Briefcase,
    },
    {
        key: "buddies",
        label: "Exam buddies",
        href: "/survival-hub/buddies",
        icon: Users,
    },
];

function isItemActive(itemHref: string, pathname: string): boolean {
    if (itemHref === "/survival-hub") {
        return pathname === "/survival-hub";
    }
    return pathname === itemHref || pathname.startsWith(itemHref + "/");
}

type NavListProps = {
    pathname: string;
    compact?: boolean;
    onNavigate?: () => void;
};

const NavList = memo(function NavList({
    pathname,
    compact = false,
    onNavigate,
}: NavListProps) {
    const navigate = useNavigate();

    return (
        <>
            {!compact && (
                <p className="px-2 pt-1.5 pb-1.5
                              text-[10px] font-bold uppercase tracking-wider
                              text-slate-500 dark:text-slate-400">
                    Navigate
                </p>
            )}

            {NAV.map((item) => {
                const active = isItemActive(item.href, pathname);
                const Icon = item.icon;

                return (
                    <button
                        key={item.key}
                        onClick={() => {
                            tap();
                            navigate(item.href);
                            onNavigate?.();
                        }}
                        className={`w-full flex items-center gap-2.5
                                    h-9 rounded-lg mb-0.5
                                    text-left text-[12px] font-bold
                                    active:scale-[0.98] transition-transform
                                    focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500
                                    ${compact ? "justify-center px-0" : "px-2.5"}
                                    ${active
                                ? "bg-slate-100 dark:bg-white/[0.06] text-slate-900 dark:text-white"
                                : "text-slate-600 dark:text-slate-400"
                            }`}
                        style={{ touchAction: "manipulation" }}
                        title={compact ? item.label : undefined}
                        aria-label={compact ? item.label : undefined}
                        aria-current={active ? "page" : undefined}
                    >
                        <Icon className="h-4 w-4 shrink-0" />
                        {!compact && <span className="truncate">{item.label}</span>}
                    </button>
                );
            })}
        </>
    );
});

// Chat-drawer style easing — smooth ease-out, deliberate feel.
const DRAWER_TRANSITION = {
    duration: 0.35,
    ease: [0.32, 0.72, 0, 1] as [number, number, number, number],
};

export default function SurvivalLayout() {
    const location = useLocation();
    const navigate = useNavigate();
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [hovered, setHovered] = useState(false);
    const home = useHomeRoute();

    const edgeStartRef = useRef<{ x: number; y: number } | null>(null);
    const scrollUnlockTimerRef = useRef<number | null>(null);
    const closeSwipeRef = useRef<{ x: number; y: number; t: number } | null>(null);

    const collapsed = !hovered;
    const asideWidth = collapsed ? RAIL_WIDTH : 256;

    useEffect(() => {
        setDrawerOpen(false);
    }, [location.pathname]);

    useEffect(() => {
        if (!drawerOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") setDrawerOpen(false);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [drawerOpen]);

    useEffect(() => {
        if (!drawerOpen) return;

        if (scrollUnlockTimerRef.current !== null) {
            window.clearTimeout(scrollUnlockTimerRef.current);
            scrollUnlockTimerRef.current = null;
        }

        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        return () => {
            scrollUnlockTimerRef.current = window.setTimeout(() => {
                document.body.style.overflow = prev;
                scrollUnlockTimerRef.current = null;
            }, 220);
        };
    }, [drawerOpen]);

    const goToDashboard = () => {
        tap();
        navigate(home, { replace: false });
    };

    return (
        <div className="h-[100dvh] w-full bg-slate-50 dark:bg-[#0d1117] overflow-hidden relative">

            {/* ── Desktop floating sidebar — overlays content ───── */}
            <div className="hidden md:block">
                <motion.aside
                    onMouseEnter={() => setHovered(true)}
                    onMouseLeave={() => setHovered(false)}
                    className="fixed left-0 top-0 bottom-0
                               flex flex-col
                               bg-white dark:bg-[#0d1117]
                               border-0
                               rounded-r-2xl
                               shadow-[4px_0_24px_-8px_rgba(0,0,0,0.12)]
                               dark:shadow-[4px_0_24px_-8px_rgba(0,0,0,0.5)]
                               overflow-hidden z-40"
                    style={{ height: "100dvh" }}
                    animate={{ width: asideWidth }}
                    transition={{ type: "spring", damping: 30, stiffness: 320 }}
                >
                    <div
                        className={`h-14 flex items-center shrink-0
                                    border-0
                                    ${collapsed ? "justify-center px-0" : "px-3 gap-2.5"}`}
                    >
                        <div className="h-9 w-9 rounded-xl
                                        bg-slate-100 dark:bg-white/[0.06]
                                        flex items-center justify-center shrink-0">
                            <MapPin className="h-4 w-4 text-slate-700 dark:text-slate-200" />
                        </div>
                        {!collapsed && (
                            <div className="min-w-0">
                                <p className="text-sm font-bold leading-tight truncate
                                              text-slate-900 dark:text-white">
                                    Survival Hub
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400
                                              leading-tight truncate">
                                    Student companion
                                </p>
                            </div>
                        )}
                    </div>

                    <nav className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-2">
                        <NavList pathname={location.pathname} compact={collapsed} />
                    </nav>

                    <div className="shrink-0 p-2
                                    border-t border-slate-200/70 dark:border-white/[0.06]">
                        <button
                            onClick={goToDashboard}
                            title={collapsed ? "Back to dashboard" : undefined}
                            aria-label={collapsed ? "Back to dashboard" : undefined}
                            className={`w-full flex items-center gap-2
                                        h-9 rounded-lg
                                        text-[12px] font-bold
                                        text-slate-600 dark:text-slate-400
                                        active:scale-[0.98] transition-transform
                                        active:bg-slate-100 dark:active:bg-white/5
                                        focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500
                                        ${collapsed ? "justify-center px-0" : "px-2.5"}`}
                            style={{ touchAction: "manipulation" }}
                        >
                            <ChevronLeft className="h-4 w-4 shrink-0" />
                            {!collapsed && <span>Back to dashboard</span>}
                        </button>
                    </div>
                </motion.aside>
            </div>

            {/* ── Content ─────────────────────────────────────── */}
            <div className="w-full h-[100dvh] min-h-0 overflow-hidden flex flex-col md:pl-[68px]">
                <header className="md:hidden shrink-0 flex items-center gap-2 px-2 h-14
                                   bg-white dark:bg-[#0d1117]
                                   border-0
                                   z-30 safe-top">
                    <button
                        onClick={() => {
                            tap();
                            setDrawerOpen(true);
                        }}
                        aria-label="Open menu"
                        className="h-10 w-10 rounded-full flex items-center justify-center
                                   text-slate-700 dark:text-slate-200
                                   active:bg-slate-100 dark:active:bg-white/5
                                   focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        style={{ touchAction: "manipulation" }}
                    >
                        <Menu className="h-5 w-5" strokeWidth={2.5} />
                    </button>
                    <div className="flex-1 min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider
                                      text-slate-500 dark:text-slate-400 leading-none mb-1">
                            Survival Hub
                        </p>
                        <h1 className="text-sm font-bold leading-tight truncate
                                       text-slate-900 dark:text-white">
                            Student companion
                        </h1>
                    </div>
                </header>

                <Outlet />
            </div>

            {/* ── Mobile left-edge swipe-to-open ───────────────── */}
            {!drawerOpen && (
                <div
                    className="md:hidden fixed left-0 top-0 bottom-0 w-4 z-[9998]"
                    style={{ touchAction: "pan-y" }}
                    onPointerDown={(e) => {
                        if (e.pointerType === "mouse") return;
                        edgeStartRef.current = { x: e.clientX, y: e.clientY };
                    }}
                    onPointerMove={(e) => {
                        const start = edgeStartRef.current;
                        if (!start) return;
                        const dx = e.clientX - start.x;
                        const dy = Math.abs(e.clientY - start.y);
                        if (dx > 60 && dx > dy * 1.5) {
                            tap();
                            setDrawerOpen(true);
                            edgeStartRef.current = null;
                        }
                    }}
                    onPointerUp={() => {
                        edgeStartRef.current = null;
                    }}
                    onPointerCancel={() => {
                        edgeStartRef.current = null;
                    }}
                    onPointerLeave={() => {
                        edgeStartRef.current = null;
                    }}
                />
            )}

            {/* ── Mobile drawer (chat-style slide, transparent backdrop) ── */}
            <AnimatePresence>
                {drawerOpen && (
                    <motion.div
                        className="md:hidden fixed inset-0 z-[9999] flex"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.3, ease: "easeOut" }}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Survival Hub menu"
                    >
                        {/* Transparent backdrop — page behind stays fully visible */}
                        <motion.div
                            className="absolute inset-0"
                            onClick={() => {
                                tap();
                                setDrawerOpen(false);
                            }}
                            style={{ touchAction: "manipulation" }}
                        />

                        <motion.div
                            className="relative w-72 max-w-[85vw] h-full
                                       bg-white dark:bg-[#161b22]
                                       flex flex-col
                                       rounded-r-2xl
                                       shadow-[8px_0_32px_-8px_rgba(0,0,0,0.25)]
                                       dark:shadow-[8px_0_32px_-8px_rgba(0,0,0,0.7)]
                                       pb-[env(safe-area-inset-bottom)]"
                            initial={{ x: "-100%" }}
                            animate={{ x: 0 }}
                            exit={{ x: "-100%" }}
                            transition={DRAWER_TRANSITION}
                            onPointerDown={(e) => {
                                if (e.pointerType === "mouse") return;
                                closeSwipeRef.current = {
                                    x: e.clientX,
                                    y: e.clientY,
                                    t: Date.now(),
                                };
                            }}
                            onPointerMove={(e) => {
                                const start = closeSwipeRef.current;
                                if (!start) return;
                                const dx = e.clientX - start.x;
                                const dy = Math.abs(e.clientY - start.y);
                                const dt = Date.now() - start.t;
                                if (dx < -80 && Math.abs(dx) > dy * 1.5) {
                                    closeSwipeRef.current = null;
                                    tap();
                                    setDrawerOpen(false);
                                } else if (dx < -30 && dt < 250 && Math.abs(dx) > dy) {
                                    closeSwipeRef.current = null;
                                    tap();
                                    setDrawerOpen(false);
                                }
                            }}
                            onPointerUp={() => {
                                closeSwipeRef.current = null;
                            }}
                            onPointerCancel={() => {
                                closeSwipeRef.current = null;
                            }}
                            style={{ touchAction: "pan-y" }}
                        >
                            <div className="shrink-0 flex items-center gap-2 px-2 h-14
                                            border-0">
                                <button
                                    onClick={() => {
                                        tap();
                                        setDrawerOpen(false);
                                    }}
                                    aria-label="Close menu"
                                    className="h-10 w-10 rounded-full flex items-center justify-center
                                               text-slate-700 dark:text-slate-200
                                               active:bg-slate-100 dark:active:bg-white/5
                                               focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                                    style={{ touchAction: "manipulation" }}
                                >
                                    <X className="h-5 w-5" strokeWidth={2.5} />
                                </button>
                                <div className="flex-1 min-w-0">
                                    <p className="text-[10px] font-bold uppercase tracking-wider
                                                  text-slate-500 dark:text-slate-400 leading-none mb-1">
                                        Survival Hub
                                    </p>
                                    <h2 className="text-sm font-bold leading-tight truncate
                                                   text-slate-900 dark:text-white">
                                        Student companion
                                    </h2>
                                </div>
                            </div>

                            <nav className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-2">
                                <NavList
                                    pathname={location.pathname}
                                    onNavigate={() => setDrawerOpen(false)}
                                />
                            </nav>

                            <div className="shrink-0 p-2
                                            border-t border-slate-200/70 dark:border-white/[0.06]">
                                <button
                                    onClick={() => {
                                        setDrawerOpen(false);
                                        goToDashboard();
                                    }}
                                    className="w-full flex items-center gap-2
                                               h-10 px-2.5 rounded-lg
                                               text-[12px] font-bold
                                               text-slate-600 dark:text-slate-400
                                               active:scale-[0.98] transition-transform
                                               active:bg-slate-100 dark:active:bg-white/5
                                               focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                                    style={{ touchAction: "manipulation" }}
                                >
                                    <ChevronLeft className="h-4 w-4 shrink-0" />
                                    <span>Back to dashboard</span>
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}