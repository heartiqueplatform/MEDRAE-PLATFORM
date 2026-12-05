// src/workbench/WorkbenchLayout.tsx
// Full-screen shell.
//   • Mobile / tablet: floating pill trigger + slide-in drawer,
//     swipe-from-left-edge to open, swipe-left-to-close,
//     bottom tab bar with "More" opening the drawer.
//   • Desktop (lg+): persistent icon rail on the left that expands
//     on hover (Supabase-style). Floating pill + bottom tabs hidden.
//   • Bottom tabs filtered by user's enabled_modules setting.
import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
    LayoutDashboard, CheckSquare, Calendar, Clock, NotebookPen,
    Target, FileText, Wallet, Settings as SettingsIcon, ChevronLeft,
    MoreHorizontal, Stethoscope, Building2, SlidersHorizontal, Menu, X,
} from "lucide-react";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useSettings } from "./settings/useSettings";
import type { ModuleId } from "./settings/defaults";
import { H2, META } from "./ui/tokens";
import { useUserRole } from "@/context/UserRoleContext";
import { NotificationBridge } from "./notifications/NotificationBridge";

// ── tab model ───────────────────────────────────────────────
type Tab = {
    to: string;
    label: string;
    icon: typeof LayoutDashboard;
    end?: boolean;
    moduleId?: ModuleId;
};

const PRIMARY_TABS: Tab[] = [
    { to: "/workbench", label: "Home", icon: LayoutDashboard, end: true },
    { to: "/workbench/tasks", label: "Tasks", icon: CheckSquare, moduleId: "tasks" },
    { to: "/workbench/calendar", label: "Calendar", icon: Calendar, moduleId: "calendar" },
    { to: "/workbench/shifts", label: "Shifts", icon: Clock, moduleId: "shifts" },
];

const MORE_TABS: Tab[] = [
    { to: "/workbench/clinical-log", label: "Clinical logbook", icon: Stethoscope, moduleId: "clinical-log" },
    { to: "/workbench/placements", label: "Placements", icon: Building2, moduleId: "placements" },
    { to: "/workbench/notes", label: "Notes", icon: NotebookPen, moduleId: "notes" },
    { to: "/workbench/goals", label: "Goals", icon: Target, moduleId: "goals" },
    { to: "/workbench/documents", label: "Documents", icon: FileText, moduleId: "documents" },
    { to: "/workbench/finance", label: "Finance", icon: Wallet, moduleId: "finance" },
    { to: "/workbench/reports", label: "Reports", icon: FileText, moduleId: "reports" },
    { to: "/workbench/personalisation", label: "Personalisation", icon: SlidersHorizontal },
    { to: "/workbench/settings", label: "Settings", icon: SettingsIcon },
];

// ── tap-safe helper ─────────────────────────────────────────
// Makes a tappable element never steal focus and never trigger the
// soft keyboard, while preserving the tap → click chain so NavLink /
// onClick still fire. Applied to every footer / drawer / header tap.
//
// Why each part exists:
//   • tabIndex={-1}      → element is not in the tab order and not
//                          focusable by tap in most engines.
//   • onMouseDown prev.  → stops desktop focus AND the focus step in
//                          the synthetic tap chain on hybrid devices.
//                          Does NOT block click on <button>/<a>.
//   • onTouchStart blur  → if an input elsewhere is still focused
//                          (e.g. a Notes editor), blur it BEFORE the
//                          browser's "restore focus / scroll into
//                          view" heuristic runs. No preventDefault,
//                          so the tap→click on iOS still resolves.
//   • onTouchEnd blur    → belt-and-braces: if the browser refocused
//                          something during the tap, blur it again.
const tapSafe = {
    tabIndex: -1 as const,
    onMouseDown: (e: React.MouseEvent) => {
        e.preventDefault();
    },
    onTouchStart: (_e: React.TouchEvent) => {
        const active = document.activeElement as HTMLElement | null;
        if (active && active !== document.body && typeof active.blur === "function") {
            active.blur();
        }
    },
    onTouchEnd: (_e: React.TouchEvent) => {
        const active = document.activeElement as HTMLElement | null;
        if (active && active !== document.body && typeof active.blur === "function") {
            active.blur();
        }
    },
};

// Blur any focused input before a tap anywhere inside a scroll container
// resolves. Fires in the capture phase so it beats child handlers and the
// browser's scroll-into-view heuristic.
const blurActiveOnTouchCapture = () => {
    const active = document.activeElement as HTMLElement | null;
    if (active && active !== document.body && typeof active.blur === "function") {
        active.blur();
    }
};

// Resolve the direct role-specific dashboard URL.
function dashboardUrlFor(role?: string | null): string {
    const r = (role ?? "").trim().toLowerCase();
    if (r === "tutor") return "/dashboard/tutor";
    if (r === "staff") return "/dashboard/staff";
    if (r === "student") return "/dashboard/student";
    // Unknown role → send to the neutral dashboard that redirects by role
    return "/dashboard";
}
// ── floating trigger (mobile / tablet only) ───────────────
function FloatingTrigger({ onClick }: { onClick: () => void }) {
    return (
        <motion.button
            initial={{ opacity: 0, y: -8, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay: 0.15, type: "spring", damping: 28, stiffness: 320 }}
            onClick={onClick}
            aria-label="Open menu"
            {...tapSafe}
            className="lg:hidden fixed top-[calc(env(safe-area-inset-top)+10px)] left-3 z-[50]
                       flex items-center gap-2 h-10 pl-2 pr-3.5
                       rounded-full bg-background/90 backdrop-blur-xl
                       shadow-[0_2px_12px_rgba(0,0,0,0.08)]
                       active:scale-[0.96] transition-transform
                       hover:bg-background"
            style={{ WebkitTapHighlightColor: "transparent", touchAction: "manipulation" }}
        >
            <div className="h-6 w-6 rounded-full bg-primary/12 flex items-center justify-center">
                <Menu className="h-3.5 w-3.5 text-primary" />
            </div>
            <span className="text-[12px] font-semibold tracking-tight">Workbench</span>
        </motion.button>
    );
}

// ── desktop icon rail (expands on hover) ──────────────────
function DesktopRail({ items, displayName, backTo }: {
    items: Tab[];
    displayName: string | null;
    backTo: string;
}) {
    const navigate = useNavigate();
    const [hovered, setHovered] = useState(false);

    return (
        <aside
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            className={`hidden lg:flex flex-col shrink-0 h-full
                        bg-background/85 backdrop-blur-xl
                        shadow-[1px_0_2px_rgba(0,0,0,0.04)]
                        transition-[width] duration-200 ease-out
                        ${hovered ? "w-60" : "w-16"}`}
        >
            {/* Header / logo */}
            <div className="shrink-0 h-14 flex items-center px-3 gap-2.5">
                <div className="h-9 w-9 rounded-2xl bg-primary/12 flex items-center justify-center shrink-0">
                    <LayoutDashboard className="h-4 w-4 text-primary" />
                </div>
                <div
                    className={`min-w-0 overflow-hidden transition-opacity duration-150
                                ${hovered ? "opacity-100" : "opacity-0 pointer-events-none"}`}
                >
                    <div className={`${H2} truncate`}>Workbench</div>
                    <div className={`${META} truncate`}>
                        {displayName ? `Hi, ${displayName}` : "Organised."}
                    </div>
                </div>
            </div>

            {/* Back to Medrae */}
            <button
                onClick={() => navigate(backTo, { replace: true })}
                className="mx-2 mb-2 flex items-center gap-2.5 h-10 rounded-xl px-2.5
                           bg-muted/50 text-foreground text-[13px] font-medium
                           hover:bg-muted/70 active:bg-muted/80 active:scale-[0.99]
                           transition-all text-left shrink-0"
            >
                <ChevronLeft className="h-4 w-4 text-muted-foreground shrink-0" />
                <span
                    className={`truncate overflow-hidden transition-opacity duration-150
                                ${hovered ? "opacity-100" : "opacity-0 pointer-events-none"}`}
                >
                    Back to Medrae
                </span>
            </button>

            {/* Nav */}
            <nav className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-2 py-2 space-y-0.5">
                {items.map((tab) => (
                    <NavLink
                        key={tab.to}
                        to={tab.to}
                        end={tab.end}
                        title={tab.label}
                        className={({ isActive }) =>
                            `flex items-center gap-2.5 h-10 rounded-xl px-2.5
                             text-[13px] font-medium transition-all
                             active:scale-[0.99]
                             ${isActive
                                ? "bg-primary/10 text-primary"
                                : "text-foreground hover:bg-muted/60 active:bg-muted/70"}`
                        }
                    >
                        <tab.icon className="h-4 w-4 text-muted-foreground shrink-0" />
                        <span
                            className={`truncate overflow-hidden transition-opacity duration-150
                                        ${hovered ? "opacity-100" : "opacity-0 pointer-events-none"}`}
                        >
                            {tab.label}
                        </span>
                    </NavLink>
                ))}
            </nav>

            {/* Footer */}
            <div className="shrink-0 px-4 py-3 text-center">
                <p
                    className={`text-[9px] tracking-[0.18em] text-muted-foreground/60 uppercase
                                transition-opacity duration-150
                                ${hovered ? "opacity-100" : "opacity-0"}`}
                >
                    v1
                </p>
            </div>
        </aside>
    );
}

// ── slide-in drawer with swipe-to-close (mobile / tablet) ─
function WorkbenchDrawer({
    open,
    onOpenChange,
    items,
    displayName,
    backTo,
}: {
    open: boolean;
    onOpenChange: (v: boolean) => void;
    items: Tab[];
    displayName: string | null;
    backTo: string;
}) {
    const navigate = useNavigate();

    // Lock body scroll while open
    useEffect(() => {
        if (!open) return;
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = prev;
        };
    }, [open]);

    // Escape closes
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onOpenChange(false);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, onOpenChange]);

    function go(to: string, replace = false) {
        navigate(to, replace ? { replace: true } : undefined);
        onOpenChange(false);
    }

    return (
        <AnimatePresence>
            {open && (
                <>
                    {/* invisible click-catcher — closes on tap outside, no visual, no blur, no flash */}
                    <motion.div
                        key="backdrop"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.12 }}
                        onClick={() => onOpenChange(false)}
                        className="fixed inset-0 z-[90]"
                        style={{ backgroundColor: "transparent" }}
                    />

                    {/* panel */}
                    <motion.aside
                        key="panel"
                        initial={{ x: "-100%" }}
                        animate={{ x: 0 }}
                        exit={{ x: "-100%" }}
                        transition={{ type: "spring", damping: 30, stiffness: 380, mass: 0.6 }}
                        drag="x"
                        dragConstraints={{ left: 0, right: 0 }}
                        dragElastic={{ left: 0.05, right: 0.5 }}
                        dragDirectionLock
                        dragSnapToOrigin
                        onDragEnd={(_, info) => {
                            if (info.offset.x < -80 || info.velocity.x < -600) {
                                onOpenChange(false);
                            }
                        }}
                        style={{ touchAction: "pan-y", willChange: "transform" }}
                        className="fixed left-0 top-0 bottom-0 z-[91] w-[80%] max-w-[320px]
                                   bg-background rounded-r-xl
                                   shadow-[8px_0_32px_rgba(0,0,0,0.10)]
                                   flex flex-col safe-top safe-bottom"
                    >
                        {/* header */}
                        <div className="px-4 pt-3 pb-2 flex items-center justify-between shrink-0">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <div className="h-9 w-9 rounded-2xl bg-primary/12 flex items-center justify-center shrink-0">
                                    <LayoutDashboard className="h-4 w-4 text-primary" />
                                </div>
                                <div className="min-w-0">
                                    <div className={`${H2} truncate`}>Workbench</div>
                                    <div className={`${META} truncate`}>
                                        {displayName ? `Hi, ${displayName}` : "Your nursing life, organised."}
                                    </div>
                                </div>
                            </div>
                            <button
                                onClick={() => onOpenChange(false)}
                                aria-label="Close menu"
                                {...tapSafe}
                                className="h-8 w-8 rounded-full bg-muted/70 hover:bg-muted
                                           flex items-center justify-center shrink-0
                                           active:scale-90 transition-transform"
                                style={{ touchAction: "manipulation" }}
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        {/* Back to Medrae */}
                        <button
                            onClick={() => go(backTo, true)}
                            {...tapSafe}
                            className="mx-2 mb-2 flex items-center gap-2.5 h-10 rounded-xl px-2.5
                                       bg-muted/50 text-foreground text-[13px] font-medium
                                       hover:bg-muted/70 active:bg-muted/80 active:scale-[0.99]
                                       transition-all text-left shrink-0"
                            style={{ touchAction: "manipulation" }}
                        >
                            <ChevronLeft className="h-4 w-4 text-muted-foreground shrink-0" />
                            <span className="truncate">Back to Medrae</span>
                        </button>

                        {/* nav */}
                        <nav
                            onTouchStartCapture={blurActiveOnTouchCapture}
                            className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-2 py-2 space-y-0.5"
                            style={{ touchAction: "manipulation" }}
                        >
                            {items.map((tab) => (
                                <NavLink
                                    key={tab.to}
                                    to={tab.to}
                                    end={tab.end}
                                    onClick={() => onOpenChange(false)}
                                    {...tapSafe}
                                    className={({ isActive }) =>
                                        `flex items-center gap-2.5 h-10 rounded-xl px-2.5
                                         text-[13px] font-medium transition-all
                                         active:scale-[0.99]
                                         ${isActive
                                            ? "bg-primary/10 text-primary"
                                            : "text-foreground hover:bg-muted/60 active:bg-muted/70"}`
                                    }
                                >
                                    <tab.icon className="h-4 w-4 text-muted-foreground shrink-0" />
                                    <span className="truncate">{tab.label}</span>
                                </NavLink>
                            ))}
                        </nav>

                        {/* footer hint */}
                        <div className="shrink-0 px-4 py-3 text-center">
                            <p className="text-[9px] tracking-[0.18em] text-muted-foreground/60 uppercase">
                                Workbench · v1
                            </p>
                        </div>
                    </motion.aside>
                </>
            )}
        </AnimatePresence>
    );
}

// ── root layout ────────────────────────────────────────────
export function WorkbenchLayout() {
    const navigate = useNavigate();
    const location = useLocation();
    const { profile } = useUserProfile();
    const { data: settings } = useSettings();
    const { role: authRole } = useUserRole();
    const [drawerOpen, setDrawerOpen] = useState(false);

    // Close drawer on route change
    useEffect(() => {
        setDrawerOpen(false);
    }, [location.pathname]);

    // ── swipe-from-left-edge opens drawer (touch only) ───────
    const touchStartX = useRef<number | null>(null);
    const touchStartY = useRef<number | null>(null);
    const drawerOpenRef = useRef(drawerOpen);

    // keep ref in sync — lets the touch effect bind ONCE without re-binding on toggle
    useEffect(() => {
        drawerOpenRef.current = drawerOpen;
    }, [drawerOpen]);

    useEffect(() => {
        const isTouch =
            typeof window !== "undefined" &&
            ("ontouchstart" in window || navigator.maxTouchPoints > 0);
        if (!isTouch) return;

        const EDGE = 24;   // px from left edge
        const MOVE_X = 60; // px to trigger open

        const onTouchStart = (e: TouchEvent) => {
            if (drawerOpenRef.current) return;
            const t = e.touches[0];
            if (t.clientX <= EDGE) {
                touchStartX.current = t.clientX;
                touchStartY.current = t.clientY;
            } else {
                touchStartX.current = null;
                touchStartY.current = null;
            }
        };

        const onTouchMove = (e: TouchEvent) => {
            if (touchStartX.current === null || touchStartY.current === null) return;
            const t = e.touches[0];
            const dx = t.clientX - touchStartX.current;
            const dy = Math.abs(t.clientY - touchStartY.current);
            // Must be predominantly horizontal
            if (dx > MOVE_X && dy < 40) {
                setDrawerOpen(true);
                touchStartX.current = null;
                touchStartY.current = null;
            }
        };

        const onTouchEnd = () => {
            touchStartX.current = null;
            touchStartY.current = null;
        };
        window.addEventListener("touchstart", onTouchStart, { passive: true });
        window.addEventListener("touchmove", onTouchMove, { passive: true });
        window.addEventListener("touchend", onTouchEnd, { passive: true });
        return () => {
            window.removeEventListener("touchstart", onTouchStart);
            window.removeEventListener("touchmove", onTouchMove);
            window.removeEventListener("touchend", onTouchEnd);
        };
    }, []); // ← bind once, no churn during open/close

    // Filter tabs by user's enabled modules
    const enabled = useMemo(
        () => new Set(settings.enabled_modules),
        [settings.enabled_modules],
    );

    const visiblePrimary = useMemo(
        () => PRIMARY_TABS.filter((t) => !t.moduleId || enabled.has(t.moduleId)),
        [enabled],
    );

    // Drawer / rail shows all primary + all more, deduped
    const drawerItems = useMemo(() => {
        const seen = new Set<string>();
        const out: Tab[] = [];
        for (const t of [
            ...visiblePrimary,
            ...MORE_TABS.filter((t) => !t.moduleId || enabled.has(t.moduleId)),
        ]) {
            if (!seen.has(t.to)) {
                seen.add(t.to);
                out.push(t);
            }
        }
        return out;
    }, [visiblePrimary, enabled]);

    // Bottom bar column count
    const columnCount = Math.min(5, Math.max(2, visiblePrimary.length + 1));

    const displayName = profile?.name ? profile.name.split(" ")[0] : null;

    const backTo = useMemo(
        () => dashboardUrlFor(profile?.role),
        [profile?.role],
    );

    return (
        <div className="h-[100dvh] w-full flex bg-background overflow-hidden">
            {/* Desktop rail — persistent, expands on hover */}
            <DesktopRail
                items={drawerItems}
                displayName={displayName}
                backTo={backTo}
            />

            {/* Main column */}
            <div className="flex-1 min-w-0 flex flex-col">
                {/* Notifications — permission, channels, boot resync, tap routing */}
                <NotificationBridge />
                {/* Floating trigger — mobile / tablet only */}
                <FloatingTrigger onClick={() => setDrawerOpen(true)} />

                {/* Drawer — mobile / tablet only (rendered but hidden on lg via trigger being the only entry) */}
                <WorkbenchDrawer
                    open={drawerOpen}
                    onOpenChange={setDrawerOpen}
                    items={drawerItems}
                    displayName={displayName}
                    backTo={backTo}
                />

                {/* Header — mobile only (desktop uses the rail) */}
                <header
                    className="lg:hidden flex-shrink-0 w-full flex items-center gap-2
                               pl-[136px] pr-3 sm:pr-6 pt-2.5 pb-2 sm:py-3
                               bg-background
                               shadow-[0_1px_2px_rgba(0,0,0,0.04)]
                               z-30 safe-top"
                >
                    <div className="flex-1" />
                    <button
                        onClick={() => navigate(backTo, { replace: true })}
                        aria-label="Back to Medrae"
                        {...tapSafe}
                        className="flex items-center gap-2 h-9 pl-2.5 pr-3 rounded-full
                                   bg-muted hover:bg-muted/80 active:scale-[0.97]
                                   transition-all shrink-0"
                        style={{ touchAction: "manipulation" }}
                    >
                        <ChevronLeft className="h-4 w-4 text-muted-foreground shrink-0" />
                        <span className="text-[12.5px] font-medium text-foreground truncate">
                            Back to Medrae
                        </span>
                    </button>
                </header>

                {/* Scrolling content */}
                <main
                    id="workbench-scroll"
                    tabIndex={-1}
                    className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden no-scrollbar
                               focus:outline-none"
                >
                    <div className="mx-auto max-w-5xl px-4 md:px-6 lg:px-8 py-4 md:py-6 pb-24 lg:pb-6">
                        <Outlet />
                    </div>
                </main>

                {/* Bottom tabs — mobile / tablet only */}
                <nav
                    onTouchStartCapture={blurActiveOnTouchCapture}
                    className="lg:hidden flex-shrink-0 w-full bg-background
                               shadow-[0_-1px_2px_rgba(0,0,0,0.04)] safe-bottom"
                    aria-label="Workbench navigation"
                    style={{ touchAction: "manipulation" }}
                >
                    <div
                        className="mx-auto max-w-2xl grid h-16"
                        style={{ gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))` }}
                    >
                        {visiblePrimary.map((tab) => (
                            <NavLink
                                key={tab.to}
                                to={tab.to}
                                end={tab.end}
                                {...tapSafe}
                                className={({ isActive }) =>
                                    `flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium
                                     transition-colors active:scale-[0.97]
                                     ${isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"}`
                                }
                            >
                                <tab.icon className="h-5 w-5" />
                                {tab.label}
                            </NavLink>
                        ))}

                        {/* More → opens drawer */}
                        <button
                            onClick={() => setDrawerOpen(true)}
                            {...tapSafe}
                            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium
                                       text-muted-foreground hover:text-foreground active:scale-[0.97]
                                       transition-all"
                        >
                            <MoreHorizontal className="h-5 w-5" />
                            More
                        </button>
                    </div>
                </nav>
            </div>
        </div>
    );
}