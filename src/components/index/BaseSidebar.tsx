// src/components/index/BaseSidebar.tsx
import { useState, useEffect, useRef, useCallback } from "react";
import { Link } from "react-router-dom";
import { UserPlus, X } from "lucide-react";
import {
    ACCENT_MAP,
    doScroll,
    handleExitSystem,
    type SidebarAccent,
    type ScrollSection,
    type GuideLink,
} from "./navShared";

// Re-export so existing imports from "./BaseSidebar" still work
export type { SidebarAccent, ScrollSection, GuideLink };

/* ═══════════════════════════════════════════════════════════════
   SWIPE TUNING
   ═══════════════════════════════════════════════════════════════ */
const EDGE_ZONE_PX = 28;        // how close to the left edge a drag must start to open
const OPEN_THRESHOLD_PX = 55;   // horizontal distance to commit an open swipe
const CLOSE_THRESHOLD_PX = 70;  // horizontal distance to commit a close swipe
const MAX_VERTICAL_DRIFT = 45;  // ignore drags that are mostly vertical
const DRAG_COMMIT_RATIO = 0.35; // fraction of drawer width to commit on release

/* ═══════════════════════════════════════════════════════════════
   MOBILE TRIGGER
   ═══════════════════════════════════════════════════════════════ */
export function BaseSidebarMobileTrigger({
    onOpen,
    hidden = false,
}: {
    onOpen: () => void;
    hidden?: boolean;
}) {
    if (hidden) return null;
    return (
        <button
            onClick={onOpen}
            className="lg:hidden fixed bottom-20 right-4 z-[60]
                 flex items-center justify-center
                 h-12 w-12 md:h-13 md:w-13
                 rounded-full bg-white/95 backdrop-blur-md
                 shadow-lg shadow-slate-900/10 hover:shadow-slate-900/20
                 hover:scale-[1.03] active:scale-[0.97]
                 transition-all duration-200"
            style={{ touchAction: "manipulation" }}
            aria-label="Open menu"
        >
            <img
                src="/pwa-192x192.jpeg"
                alt=""
                className="h-7 w-7 md:h-8 md:w-8 rounded-full shrink-0"
            />
        </button>
    );
}

/* ═══════════════════════════════════════════════════════════════
   MOBILE DRAWER  (with edge-swipe open + swipe-left close + live drag)
   ═══════════════════════════════════════════════════════════════ */
export function BaseSidebarDrawer({
    open,
    onClose,
    onOpen,
    accent,
    roleLabel,
    homeRoute,
    sections,
    guides,
    exploreLabel = "Explore",
    guidesLabel = "Revision Guides",
}: {
    open: boolean;
    onClose: () => void;
    /** Optional — enables edge-swipe-to-open when provided. */
    onOpen?: () => void;
    accent: SidebarAccent;
    roleLabel: string;
    homeRoute: string;
    sections: readonly ScrollSection[];
    guides: readonly GuideLink[];
    exploreLabel?: string;
    guidesLabel?: string;
}) {
    const A = ACCENT_MAP[accent];

    /* ---------- mount + show state (unchanged) ---------- */
    const [mounted, setMounted] = useState(open);
    const [show, setShow] = useState(false);

    useEffect(() => {
        if (open) {
            setMounted(true);
            const id = setTimeout(() => setShow(true), 20);
            return () => clearTimeout(id);
        } else {
            setShow(false);
            const id = setTimeout(() => setMounted(false), 320);
            return () => clearTimeout(id);
        }
    }, [open]);

    /* ---------- live drag offset (px, 0 = open, -width = closed) ---------- */
    const drawerRef = useRef<HTMLElement | null>(null);
    const [dragX, setDragX] = useState<number | null>(null); // null = not dragging
    const dragState = useRef({
        startX: 0,
        startY: 0,
        baseX: 0,
        active: false,
        horizontal: false,
    });

    /* ---------- lock body scroll while open ---------- */
    useEffect(() => {
        if (!mounted) return;
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = prev;
        };
    }, [mounted]);

    /* ---------- edge-swipe-to-open (window-level, passive) ---------- */
    useEffect(() => {
        if (!onOpen || open) return;

        let startX = 0;
        let startY = 0;
        let tracking = false;
        let fromEdge = false;

        const onStart = (e: TouchEvent) => {
            const t = e.touches[0];
            if (!t) return;
            startX = t.clientX;
            startY = t.clientY;
            fromEdge = t.clientX <= EDGE_ZONE_PX;
            tracking = fromEdge;
        };

        const onMove = (e: TouchEvent) => {
            if (!tracking) return;
            const t = e.touches[0];
            if (!t) return;
            const dx = t.clientX - startX;
            const dy = Math.abs(t.clientY - startY);
            // Abandon if clearly vertical
            if (dy > MAX_VERTICAL_DRIFT && dy > Math.abs(dx)) tracking = false;
        };

        const onEnd = (e: TouchEvent) => {
            if (!tracking) return;
            tracking = false;
            const t = e.changedTouches[0];
            if (!t) return;
            const dx = t.clientX - startX;
            const dy = Math.abs(t.clientY - startY);
            if (dy > MAX_VERTICAL_DRIFT) return;
            if (dx > OPEN_THRESHOLD_PX) onOpen();
        };

        window.addEventListener("touchstart", onStart, { passive: true });
        window.addEventListener("touchmove", onMove, { passive: true });
        window.addEventListener("touchend", onEnd, { passive: true });
        window.addEventListener("touchcancel", onEnd, { passive: true });

        return () => {
            window.removeEventListener("touchstart", onStart);
            window.removeEventListener("touchmove", onMove);
            window.removeEventListener("touchend", onEnd);
            window.removeEventListener("touchcancel", onEnd);
        };
    }, [onOpen, open]);

    /* ---------- live drag on the drawer (swipe-left to close) ---------- */
    const onTouchStart = useCallback(
        (e: React.TouchEvent) => {
            if (!show) return;
            const t = e.touches[0];
            if (!t) return;
            dragState.current = {
                startX: t.clientX,
                startY: t.clientY,
                baseX: 0,
                active: true,
                horizontal: false,
            };
        },
        [show]
    );

    const onTouchMove = useCallback((e: React.TouchEvent) => {
        const s = dragState.current;
        if (!s.active) return;
        const t = e.touches[0];
        if (!t) return;

        const dx = t.clientX - s.startX;
        const dy = t.clientY - s.startY;

        // First significant movement decides axis
        if (!s.horizontal) {
            if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
            if (Math.abs(dy) > Math.abs(dx)) {
                s.active = false; // let vertical scroll win
                return;
            }
            s.horizontal = true;
        }

        // Only allow dragging left (negative). Clamp at drawer width.
        const width = drawerRef.current?.offsetWidth ?? 280;
        const next = Math.max(-width, Math.min(0, dx));
        setDragX(next);
    }, []);

    const endDrag = useCallback(() => {
        const s = dragState.current;
        if (!s.active || !s.horizontal) {
            dragState.current.active = false;
            setDragX(null);
            return;
        }
        s.active = false;

        const width = drawerRef.current?.offsetWidth ?? 280;
        const current = dragX ?? 0;

        if (current < -width * DRAG_COMMIT_RATIO || current < -CLOSE_THRESHOLD_PX) {
            // Commit close
            setDragX(-width);
            onClose();
        } else {
            // Snap back open
            setDragX(null);
        }
    }, [dragX, onClose]);

    // Clear drag once drawer is closed
    useEffect(() => {
        if (!open) setDragX(null);
    }, [open]);

    if (!mounted) return null;

    const handleClick = (id: string) => {
        onClose();
        setTimeout(() => doScroll(id), 150);
    };

    /* translate: dragX overrides the CSS transition while dragging */
    const translateStyle: React.CSSProperties =
        dragX !== null
            ? { transform: `translateX(${dragX}px)`, transition: "none" }
            : {};

    return (
        <div className="fixed inset-0 z-[10000] lg:hidden">
            {/* Backdrop */}
            <div
                onClick={onClose}
                className={`absolute inset-0 bg-black/50 backdrop-blur-sm
                    transition-opacity duration-300
                    ${show ? "opacity-100" : "opacity-0"}`}
            />

            {/* Drawer */}
            <aside
                ref={drawerRef}
                onTouchStart={onTouchStart}
                onTouchMove={onTouchMove}
                onTouchEnd={endDrag}
                onTouchCancel={endDrag}
                className={`relative w-[280px] max-w-[85vw] h-full
                    bg-white shadow-2xl flex flex-col
                    transition-transform duration-300 ease-out
                    ${show ? "translate-x-0" : "-translate-x-full"}`}
                style={{ ...translateStyle, touchAction: "pan-y" }}
            >
                <div className="shrink-0 flex items-center justify-between px-4 py-3.5">
                    <Link to={homeRoute} className="flex items-center gap-2">
                        <img src="/pwa-192x192.jpeg" alt="" className="h-8 w-8 rounded-lg" />
                        <div>
                            <p className="text-[20px] font-bold leading-tight">
                                <span className="text-red-600">Medrae</span>{" "}
                                <span className="text-slate-800">Nursing</span>
                            </p>
                            <p className="text-[9px] font-bold tracking-wider text-slate-400">
                                {roleLabel}
                            </p>
                        </div>
                    </Link>
                    <button
                        onClick={onClose}
                        className="h-9 w-9 rounded-lg flex items-center justify-center
                       text-slate-500 active:bg-slate-100"
                        aria-label="Close menu"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto no-scrollbar">
                    <div className="p-3">
                        <p className="px-3 py-2 text-[9px] font-bold tracking-[0.2em] text-slate-400">
                            {exploreLabel}
                        </p>
                        <div className="space-y-0.5">
                            {sections.map((s) => {
                                const Icon = s.icon;
                                return (
                                    <button
                                        key={s.id}
                                        onClick={() => handleClick(s.id)}
                                        className="w-full flex items-center gap-3 px-3 py-3 rounded-xl
                               text-[13px] font-semibold text-slate-700
                               active:bg-slate-100 transition-colors"
                                        style={{ touchAction: "manipulation" }}
                                    >
                                        <span className="w-8 h-8 rounded-lg flex items-center justify-center
                                     bg-slate-100 text-slate-600">
                                            <Icon className="w-4 h-4" strokeWidth={2.2} />
                                        </span>
                                        <span className="truncate">{s.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="p-3 mt-2">
                        <p className="px-3 py-2 text-[9px] font-bold tracking-[0.2em] text-slate-400">
                            {guidesLabel}
                        </p>
                        <div className="space-y-0.5">
                            {guides.map((g) => {
                                const Icon = g.icon;
                                return (
                                    <Link
                                        key={g.to}
                                        to={g.to}
                                        onClick={onClose}
                                        className="w-full flex items-center gap-3 px-3 py-3 rounded-xl
                               text-[12px] font-semibold text-slate-700
                               active:bg-slate-100 transition-colors"
                                        style={{ touchAction: "manipulation" }}
                                    >
                                        <span className="w-8 h-8 rounded-lg flex items-center justify-center
                                     bg-slate-100 text-slate-600">
                                            <Icon className="w-4 h-4" strokeWidth={2.2} />
                                        </span>
                                        <span className="truncate">{g.label}</span>
                                    </Link>
                                );
                            })}
                        </div>
                    </div>
                </div>

                <div className="shrink-0 p-3 space-y-2">
                    <button
                        onClick={() => { onClose(); window.location.assign("/login"); }}
                        className="w-full flex items-center justify-center gap-2
                       px-3 py-3 rounded-xl text-slate-700 bg-slate-100
                       active:bg-slate-200 text-[12px] font-bold"
                        style={{ touchAction: "manipulation" }}
                    >
                        Sign In
                    </button>
                    <button
                        onClick={() => { onClose(); window.location.assign("/register"); }}
                        className={`w-full flex items-center justify-center gap-2
                       px-3 py-3 rounded-xl text-white text-[12px] font-bold
                       ${A.ctaBg}`}
                        style={{ touchAction: "manipulation" }}
                    >
                        <UserPlus className="w-3.5 h-3.5" />
                        Get Started
                    </button>
                    <button
                        onClick={() => { onClose(); handleExitSystem(); }}
                        className="w-full flex items-center justify-center gap-2
                       px-3 py-3 rounded-xl text-slate-600 bg-slate-50
                       active:bg-red-50 active:text-red-600 text-[12px] font-bold"
                        style={{ touchAction: "manipulation" }}
                    >
                        Exit System
                    </button>
                    <Link
                        to="/"
                        onClick={() => {
                            onClose();
                            localStorage.removeItem("medrae.persona");
                            sessionStorage.removeItem("medrae.seen_chooser");
                        }}
                        className="block text-center text-[11px] font-bold text-slate-500
                       active:text-slate-900 py-2"
                        style={{ touchAction: "manipulation" }}
                    >
                        Switch role
                    </Link>
                </div>
            </aside>
        </div>
    );
}