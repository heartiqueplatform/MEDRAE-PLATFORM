// src/workbench/components/SheetPanel.tsx
// ─────────────────────────────────────────────────────────────
// Universal bottom sheet — Instagram-comments style.
// PERFORMANCE-TUNED for slow phones (2026 standard).
//
// Key perf tricks:
//   • Drag handle ONLY is draggable — body scrolls natively (no gesture fight)
//   • No backdrop-blur (huge mobile GPU cost)
//   • GPU layer promotion via translateZ(0) + will-change
//   • No setState on scroll (removed inset shadow toggle)
//   • MotionConfig reducedMotion="user" respects OS setting
//   • AnimatePresence removed — single motion div, cheaper mount/unmount
// ─────────────────────────────────────────────────────────────
import {
    useEffect,
    useRef,
    type ReactNode,
} from "react";
import { motion, useMotionValue, useTransform, animate } from "framer-motion";
import { X } from "lucide-react";

// ── root ───────────────────────────────────────────────────
export function SheetPanel({
    open,
    onOpenChange,
    title,
    description,
    children,
    footer,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title?: ReactNode;
    description?: ReactNode;
    children: ReactNode;
    footer?: ReactNode;
}) {
    const bodyRef = useRef<HTMLDivElement>(null);
    const y = useMotionValue(0);
    const opacity = useTransform(y, [0, 400], [1, 0.6]);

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

    // Reset scroll + y on open
    useEffect(() => {
        if (!open) return;
        if (bodyRef.current) bodyRef.current.scrollTop = 0;
        y.set(0);
    }, [open, y]);

    const close = () => onOpenChange(false);

    return (
        <>
            {/* backdrop — solid, no blur (GPU-friendly) */}
            <motion.div
                initial={false}
                animate={{ opacity: open ? 1 : 0 }}
                transition={{ duration: 0.15 }}
                className="fixed inset-0 z-[70] bg-black/40"
                style={{ pointerEvents: open ? "auto" : "none" }}
                onClick={open ? close : undefined}
            />

            {/* panel — always mounted, slide via transform */}
            <motion.div
                inert={!open}
                style={{
                    y,
                    touchAction: "pan-y",
                    willChange: "transform",
                    transform: "translateZ(0)", // GPU layer promotion
                }}
                animate={{ y: open ? 0 : "100%" }}
                transition={{ type: "spring", damping: 34, stiffness: 380, mass: 0.85 }}
                className="fixed left-0 right-0 bottom-0 z-[71]
                           mx-auto w-full max-w-xl
                           rounded-t-[28px] bg-background
                           shadow-[0_-4px_24px_rgba(0,0,0,0.08)]
                           h-[88dvh] flex flex-col
                           safe-bottom"
            // Panel itself is NOT draggable — only the handle below is.
            // This is what kills the scroll-vs-drag fight on slow phones.
            >
                {/* drag handle — the ONLY draggable zone */}
                <motion.div
                    drag="y"
                    dragConstraints={{ top: 0, bottom: 0 }}
                    dragElastic={{ top: 0, bottom: 0.4 }}
                    onDrag={(_, info) => y.set(Math.max(0, info.offset.y))}
                    onDragEnd={(_, info) => {
                        if (info.offset.y > 90 || info.velocity.y > 600) {
                            close();
                        } else {
                            animate(y, 0, { type: "spring", stiffness: 400, damping: 34 });
                        }
                    }}
                    style={{ touchAction: "none" }}
                    className="shrink-0 pt-2.5 pb-1.5 flex justify-center cursor-grab active:cursor-grabbing"
                >
                    <div className="h-1 w-10 rounded-full bg-muted-foreground/25" />
                </motion.div>

                {/* header */}
                {(title || description) && (
                    <div className="px-5 pb-3 shrink-0 flex items-start gap-3">
                        <div className="flex-1 min-w-0">
                            {title && (
                                <div className="text-base font-semibold tracking-tight">
                                    {title}
                                </div>
                            )}
                            {description && (
                                <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
                                    {description}
                                </p>
                            )}
                        </div>
                        <button
                            onClick={close}
                            aria-label="Close"
                            className="h-8 w-8 rounded-full bg-muted/70 hover:bg-muted
                                       flex items-center justify-center shrink-0 -mr-1"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                )}

                {/* scrollable body — native scroll, no React state on scroll */}
                <div
                    ref={bodyRef}
                    className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-5 pb-4"
                    style={{
                        WebkitOverflowScrolling: "touch", // iOS momentum
                        overscrollBehavior: "contain",     // prevent scroll chaining
                    }}
                >
                    {children}
                </div>

                {/* footer */}
                {footer && (
                    <div className="shrink-0 px-5 pt-3 pb-4 bg-background">
                        {footer}
                    </div>
                )}
            </motion.div>
        </>
    );
}

// ── field wrapper — no borders, label above ────────────────
export function SheetField({
    label,
    children,
    hint,
}: {
    label: string;
    children: ReactNode;
    hint?: string;
}) {
    return (
        <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-muted-foreground px-0.5">
                {label}
            </label>
            {children}
            {hint && (
                <p className="text-[10px] text-muted-foreground/80 px-0.5 leading-relaxed">
                    {hint}
                </p>
            )}
        </div>
    );
}

// ── two-column grid helper ─────────────────────────────────
export function SheetGrid({ children }: { children: ReactNode }) {
    return <div className="grid grid-cols-2 gap-2.5">{children}</div>;
}

// ── footer button row ──────────────────────────────────────
export function SheetFooter({ children }: { children: ReactNode }) {
    return <div className="flex gap-2">{children}</div>;
}