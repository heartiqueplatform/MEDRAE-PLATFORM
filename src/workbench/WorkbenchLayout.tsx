// src/workbench/WorkbenchLayout.tsx
// Full-screen shell.
//   • Desktop (lg+): left icon rail that expands to a labelled rail on hover.
//   • Mobile: sticky header + bottom tab bar + smart slide-in side menu.
//   • Internally scrolling <main>, bottom safe area, no borders anywhere.
//   • Bottom tabs filtered by user's enabled_modules setting.
import { useEffect, useMemo, useState } from "react";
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
import { BTN_GHOST, H2, META } from "./ui/tokens";

// ── tab model ───────────────────────────────────────────────
type Tab = {
    to: string;
    label: string;
    icon: typeof LayoutDashboard;
    end?: boolean;
    moduleId?: ModuleId; // undefined = always visible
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

// ── desktop rail (lg+) ─────────────────────────────────────
// Static list of nav items rendered in the rail. Uses the
// visible arrays computed from settings.
function DesktopRail({ items }: { items: Tab[] }) {
    // Rail width: 64px collapsed (icons only), 220px expanded (labels).
    // We keep width in CSS via tailwind classes rather than motion so
    // text can be clipped cleanly at all times without reflow jank.
    const [expanded, setExpanded] = useState(false);

    return (
        <motion.aside
            onMouseEnter={() => setExpanded(true)}
            onMouseLeave={() => setExpanded(false)}
            onFocusCapture={() => setExpanded(true)}
            onBlurCapture={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setExpanded(false);
                }
            }}
            animate={{ width: expanded ? 220 : 64 }}
            transition={{ type: "spring", damping: 32, stiffness: 320, mass: 0.9 }}
            className="hidden lg:flex flex-col shrink-0 h-[100dvh] sticky top-0
                       bg-card/70 backdrop-blur-xl
                       shadow-[2px_0_8px_rgba(0,0,0,0.03)] overflow-hidden z-30"
        >
            {/* brand / back */}
            <div className="pt-3 pb-1 px-2 shrink-0">
                <button
                    onClick={() => window.history.length > 1 ? window.history.back() : undefined}
                    aria-label="Back"
                    className={`${BTN_GHOST} !w-full !h-10 !rounded-xl flex items-center gap-2.5 px-2.5`}
                >
                    <ChevronLeft className="h-5 w-5 shrink-0" />
                    <span
                        className={`text-xs font-medium whitespace-nowrap overflow-hidden
                                    transition-opacity duration-150 ${expanded ? "opacity-100" : "opacity-0"}`}
                    >
                        Back
                    </span>
                </button>
            </div>

            {/* nav */}
            <nav className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-2 py-2 space-y-1">
                {items.map((tab) => (
                    <NavLink
                        key={tab.to}
                        to={tab.to}
                        end={tab.end}
                        className={({ isActive }) =>
                            `flex items-center gap-2.5 h-10 rounded-xl px-2.5
                             text-[12px] font-medium transition-colors
                             ${isActive
                                ? "bg-primary/10 text-primary"
                                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground active:bg-muted/70"}`
                        }
                    >
                        <tab.icon className="h-5 w-5 shrink-0" />
                        <span
                            className={`whitespace-nowrap overflow-hidden
                                        transition-opacity duration-150 ${expanded ? "opacity-100" : "opacity-0"}`}
                        >
                            {tab.label}
                        </span>
                    </NavLink>
                ))}
            </nav>

            {/* settings pinned to bottom (always visible even if not in settings list) */}
            <div className="shrink-0 px-2 pb-3 pt-1">
                <NavLink
                    to="/workbench/settings"
                    className={({ isActive }) =>
                        `flex items-center gap-2.5 h-10 rounded-xl px-2.5
                         text-[12px] font-medium transition-colors
                         ${isActive
                            ? "bg-primary/10 text-primary"
                            : "text-muted-foreground hover:bg-muted/60 hover:text-foreground active:bg-muted/70"}`
                    }
                >
                    <SettingsIcon className="h-5 w-5 shrink-0" />
                    <span
                        className={`whitespace-nowrap overflow-hidden
                                    transition-opacity duration-150 ${expanded ? "opacity-100" : "opacity-0"}`}
                    >
                        Settings
                    </span>
                </NavLink>
            </div>
        </motion.aside>
    );
}

// ── mobile side panel (slide from left) ────────────────────
function MobileSidePanel({
    open,
    onOpenChange,
    items,
}: {
    open: boolean;
    onOpenChange: (v: boolean) => void;
    items: Tab[];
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

    // Close on Escape
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onOpenChange(false);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, onOpenChange]);

    return (
        <AnimatePresence>
            {open && (
                <>
                    {/* backdrop */}
                    <motion.div
                        key="m-backdrop"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.18 }}
                        onClick={() => onOpenChange(false)}
                        className="fixed inset-0 z-[70] bg-black/40 backdrop-blur-[2px] lg:hidden"
                    />

                    {/* panel */}
                    <motion.aside
                        key="m-panel"
                        initial={{ x: "-100%" }}
                        animate={{ x: 0 }}
                        exit={{ x: "-100%" }}
                        transition={{ type: "spring", damping: 32, stiffness: 320, mass: 0.9 }}
                        drag="x"
                        dragConstraints={{ left: 0, right: 0 }}
                        dragElastic={{ left: 0.15, right: 0 }}
                        onDragEnd={(_, info) => {
                            if (info.offset.x < -80 || info.velocity.x < -600) {
                                onOpenChange(false);
                            }
                        }}
                        className="fixed left-0 top-0 bottom-0 z-[71] w-[78%] max-w-xs
                                   bg-background rounded-r-[24px]
                                   shadow-[4px_0_24px_rgba(0,0,0,0.08)]
                                   flex flex-col lg:hidden safe-top safe-bottom"
                        style={{ touchAction: "pan-y" }}
                    >
                        {/* header */}
                        <div className="px-4 pt-3 pb-2 flex items-center justify-between shrink-0">
                            <div className="flex items-center gap-2">
                                <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                                    <LayoutDashboard className="h-4 w-4 text-primary" />
                                </div>
                                <div className="min-w-0">
                                    <div className={`${H2} truncate`}>Workbench</div>
                                    <div className={`${META} truncate`}>
                                        Your nursing life, organised.
                                    </div>
                                </div>
                            </div>
                            <button
                                onClick={() => onOpenChange(false)}
                                aria-label="Close menu"
                                className="h-8 w-8 rounded-full bg-muted/70 hover:bg-muted
                                           flex items-center justify-center shrink-0"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                        {/* Back to Medrae — exit hatch (mobile side panel) */}
                        <button
                            onClick={() => {
                                onOpenChange(false);
                                navigate("/dashboard");
                            }}
                            className="mx-2 mb-2 flex items-center gap-2.5 h-10 rounded-xl px-2.5
               bg-muted/50 text-foreground text-[13px] font-medium
               hover:bg-muted/70 active:bg-muted/80 active:scale-[0.99]
               transition-all text-left shrink-0"
                        >
                            <ChevronLeft className="h-4 w-4 text-muted-foreground shrink-0" />
                            <span className="truncate">Back to Medrae</span>
                        </button>
                        {/* nav */}
                        <nav className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-2 py-2 space-y-0.5">
                            {items.map((tab) => (
                                <button
                                    key={tab.to}
                                    onClick={() => {
                                        navigate(tab.to);
                                        onOpenChange(false);
                                    }}
                                    className="w-full flex items-center gap-2.5 h-10 rounded-xl px-2.5
                                               text-[13px] font-medium text-foreground
                                               hover:bg-muted/60 active:bg-muted/70 active:scale-[0.99]
                                               transition-all text-left"
                                >
                                    <tab.icon className="h-4 w-4 text-muted-foreground shrink-0" />
                                    <span className="truncate">{tab.label}</span>
                                </button>
                            ))}
                        </nav>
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

    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    // Close mobile menu on route change
    useEffect(() => {
        setMobileMenuOpen(false);
    }, [location.pathname]);

    // Filter tabs by user's enabled modules.
    const enabled = useMemo(
        () => new Set(settings.enabled_modules),
        [settings.enabled_modules],
    );

    const visiblePrimary = useMemo(
        () => PRIMARY_TABS.filter((t) => !t.moduleId || enabled.has(t.moduleId)),
        [enabled],
    );
    const visibleMore = useMemo(
        () => MORE_TABS.filter((t) => !t.moduleId || enabled.has(t.moduleId)),
        [enabled],
    );

    // Desktop rail: primary + more, deduped by `to`.
    const railItems = useMemo(() => {
        const seen = new Set<string>();
        const out: Tab[] = [];
        for (const t of [...visiblePrimary, ...visibleMore]) {
            if (!seen.has(t.to)) {
                seen.add(t.to);
                out.push(t);
            }
        }
        return out;
    }, [visiblePrimary, visibleMore]);

    // Mobile bottom bar column count (1 More slot + each visible primary).
    const columnCount = Math.min(5, Math.max(2, visiblePrimary.length + 1));

    const displayName = profile?.name
        ? profile.name.split(" ")[0]
        : null;

    return (
        <div className="h-[100dvh] w-full flex bg-background overflow-hidden">
            {/* Desktop rail */}
            <DesktopRail items={railItems} />

            {/* Mobile slide-in side menu */}
            <MobileSidePanel
                open={mobileMenuOpen}
                onOpenChange={setMobileMenuOpen}
                items={visibleMore}
            />

            {/* Main column */}
            <div className="flex-1 min-w-0 flex flex-col">
                {/* Header — mobile menu trigger on left, title centered-left */}
                <header
                    className="flex-shrink-0 w-full flex items-center gap-2 px-3 sm:px-6 py-2.5 sm:py-3
                               bg-background/85 backdrop-blur-xl
                               shadow-[0_1px_2px_rgba(0,0,0,0.04)]
                               z-30 safe-top"
                >
                    {/* Mobile: menu trigger */}
                    <button
                        onClick={() => setMobileMenuOpen(true)}
                        aria-label="Open menu"
                        className="lg:hidden flex items-center justify-center h-10 w-10 rounded-full
                                   bg-muted hover:bg-muted/80 active:scale-95 transition-all touch-manipulation"
                    >
                        <Menu className="w-5 h-5" />
                    </button>

                    {/* Back button (hidden on desktop because rail has it) */}
                    <button
                        onClick={() => navigate("/dashboard")}
                        aria-label="Back to Medrae"
                        className="hidden sm:flex lg:hidden items-center justify-center h-10 w-10 rounded-full
                                   bg-muted hover:bg-muted/80 active:scale-95 transition-all touch-manipulation"
                    >
                        <ChevronLeft className="w-5 h-5" />
                    </button>

                    <div className="flex-1 min-w-0">
                        <h1 className={`${H2} truncate`}>Workbench</h1>
                        <p className={`${META} truncate`}>
                            {displayName ? `Hi, ${displayName}` : "Your nursing life, organised."}
                        </p>
                    </div>
                </header>

                {/* Internally scrolling content */}
                <main
                    id="workbench-scroll"
                    className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden no-scrollbar"
                >
                    <div className="mx-auto max-w-5xl px-4 md:px-6 lg:px-8 py-4 md:py-6 pb-24 lg:pb-6">
                        <Outlet />
                    </div>
                </main>

                {/* Bottom tabs — mobile only */}
                <nav
                    className="lg:hidden flex-shrink-0 w-full bg-background/85 backdrop-blur-xl
                               shadow-[0_-1px_2px_rgba(0,0,0,0.04)] safe-bottom"
                    aria-label="Workbench navigation"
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

                        {/* More → opens the slide-in side panel */}
                        <button
                            onClick={() => setMobileMenuOpen(true)}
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