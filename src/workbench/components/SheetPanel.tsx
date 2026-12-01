// src/workbench/components/SheetPanel.tsx
// ─────────────────────────────────────────────────────────────
// Universal bottom sheet — Instagram-comments style.
//
// Usage:
//   <SheetPanel open={open} onOpenChange={setOpen} title="New task">
//     … form …
//     <SheetPanel.Footer>
//       <Button …>Save</Button>
//     </SheetPanel.Footer>
//   </SheetPanel>
//
// Behaviour:
//   • Slides up from bottom on open
//   • Drag handle at top (swipe down to close)
//   • Scrolls internally — page underneath does NOT scroll
//   • Rounded top corners, no border
//   • Backdrop fade-in
//   • Closes on backdrop tap
//   • Works offline, no dependencies beyond framer-motion (already installed)
// ─────────────────────────────────────────────────────────────
import {
    forwardRef,
    useEffect,
    useRef,
    useState,
    type ReactNode,
} from "react";
import { AnimatePresence, motion, useMotionValue, useTransform } from "framer-motion";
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
    const [bodyScrollable, setBodyScrollable] = useState(false);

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

    // Reset scroll to top on each open
    useEffect(() => {
        if (open && bodyRef.current) bodyRef.current.scrollTop = 0;
    }, [open]);

    return (
        <AnimatePresence>
            {open && (
                <>
                    {/* backdrop */}
                    <motion.div
                        key="backdrop"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.18 }}
                        className="fixed inset-0 z-[70] bg-black/40 backdrop-blur-[2px]"
                        onClick={() => onOpenChange(false)}
                    />

                    {/* panel */}
                    <motion.div
                        key="panel"
                        initial={{ y: "100%" }}
                        animate={{ y: 0 }}
                        exit={{ y: "100%" }}
                        transition={{ type: "spring", damping: 32, stiffness: 320, mass: 0.9 }}
                        drag="y"
                        dragConstraints={{ top: 0, bottom: 0 }}
                        dragElastic={{ top: 0, bottom: 0.55 }}
                        onDragEnd={(_, info) => {
                            // If dragged down more than 90px OR flicked down fast, close
                            if (info.offset.y > 90 || info.velocity.y > 600) {
                                onOpenChange(false);
                            }
                        }}
                        className="fixed left-0 right-0 bottom-0 z-[71]
                       mx-auto w-full max-w-xl
                       rounded-t-[28px] bg-background
                       shadow-[0_-4px_24px_rgba(0,0,0,0.08)]
                       max-h-[88dvh] flex flex-col
                       safe-bottom"
                        style={{ touchAction: "pan-y" }}
                    >
                        {/* drag handle */}
                        <div className="flex justify-center pt-2.5 pb-1.5 shrink-0">
                            <div className="h-1 w-10 rounded-full bg-muted-foreground/25" />
                        </div>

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
                                    onClick={() => onOpenChange(false)}
                                    aria-label="Close"
                                    className="h-8 w-8 rounded-full bg-muted/70 hover:bg-muted
                             flex items-center justify-center shrink-0 -mr-1"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                        )}

                        {/* scrollable body */}
                        <div
                            ref={bodyRef}
                            onScroll={(e) => {
                                setBodyScrollable((e.target as HTMLDivElement).scrollTop > 4);
                            }}
                            className={`flex-1 min-h-0 overflow-y-auto no-scrollbar px-5 pb-4 ${bodyScrollable ? "shadow-[inset_0_1px_0_rgba(0,0,0,0.03)]" : ""
                                }`}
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
            )}
        </AnimatePresence>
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