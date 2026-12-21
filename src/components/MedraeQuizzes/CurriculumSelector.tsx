// components/MedraeQuizzes/CurriculumSelector.tsx
import React, { useState, useRef, useEffect } from "react";
import { FileText, Download, X, Sparkles } from "lucide-react";
import { playSound } from "@/lib/soundManager";
import { CenteredModal } from "@/components/ui/CenteredModal";
import type { Curriculum, PaperData } from "@/hooks/useUnits";
import { exportUnitsPdf } from "@/lib/exportUnitsPdf";
import { useNavigate } from "react-router-dom";

type Props = {
    curriculum: Curriculum;
    onChange: (next: Curriculum) => void;
    papers: PaperData[];
};

const OPTIONS: { value: Curriculum; label: string }[] = [
    { value: "KRCHN", label: "KRCHN" },
    { value: "BSN", label: "BSN" },
    { value: "all", label: "All" },
];

export function CurriculumSelector({ curriculum, onChange, papers }: Props) {
    const navigate = useNavigate();
    const [exportOpen, setExportOpen] = useState(false);
    const [exporting, setExporting] = useState<Curriculum | null>(null);
    const [exportError, setExportError] = useState<string | null>(null);
    const stripRef = useRef<HTMLDivElement | null>(null);
    const didMountRef = useRef(false);

    // Center the active chip when the user switches curriculum — but NOT on
    // first mount. The previous effect ran on mount too, which scrolled the
    // strip (and potentially the page, via block:"nearest") on first paint.
    useEffect(() => {
        if (!didMountRef.current) {
            didMountRef.current = true;
            return;
        }
        const el = stripRef.current;
        if (!el) return;
        const active = el.querySelector<HTMLElement>(`[data-curriculum="${curriculum}"]`);
        if (active) {
            active.scrollIntoView({
                behavior: "smooth",
                inline: "center",
                block: "nearest",
            });
        }
    }, [curriculum]);

    const handleExport = async (choice: Curriculum) => {
        playSound("tap");
        if (navigator.vibrate) navigator.vibrate(20);

        // Guard: nothing to export yet. Keep the modal open and explain.
        if (papers.length === 0) {
            setExportError("No units loaded yet. Try again in a moment.");
            return;
        }

        setExportError(null);
        setExporting(choice);
        try {
            await exportUnitsPdf(papers, choice);
            setExporting(null);
            setExportOpen(false);
        } catch {
            // Keep the modal open so the user sees the message and can retry.
            setExporting(null);
            setExportError("Could not build the PDF. Please try again.");
        }
    };

    return (
        <>
            {/* Sticky pill strip — stays pinned at the top of the scroll area.
                No solid background bar on purpose: the pills float over the
                content and the strip scrolls left-to-right. */}
            <div
                className="sticky top-0 z-20
                           -mx-2 px-2 pt-2 pb-1
                           flex gap-2 items-stretch
                           overflow-x-auto scrollbar-hide overscroll-x-contain
                           snap-x snap-mandatory"
                ref={stripRef}
                style={{ WebkitOverflowScrolling: "touch" }}
            >
                {OPTIONS.map(({ value, label }) => {
                    const isActive = curriculum === value;
                    return (
                        <button
                            key={value}
                            type="button"
                            data-curriculum={value}
                            onClick={() => {
                                playSound("tap");
                                if (navigator.vibrate) navigator.vibrate(15);
                                onChange(value);
                            }}
                            aria-pressed={isActive}
                            className={`shrink-0 snap-start
                                px-4 py-2.5 rounded-xl text-[12px] md:text-sm font-bold
                                transition-all touch-manipulation
                                ${isActive
                                    ? "bg-blue-600 text-white shadow-sm shadow-blue-500/30"
                                    : "bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/[0.1]"
                                }`}
                        >
                            {label}
                        </button>
                    );
                })}

                {/* ── NSC chip — neutral, not permanently blue. It is a
                       navigation button, not a curriculum option, so it never
                       owns the active-blue state. ── */}
                <button
                    type="button"
                    onClick={() => {
                        playSound("tap");
                        if (navigator.vibrate) navigator.vibrate(20);
                        navigate("/nsc");
                    }}
                    className="shrink-0 snap-start
                        flex items-center gap-1.5 px-4 py-2.5 rounded-xl
                        text-[12px] md:text-sm font-bold transition-all touch-manipulation
                        bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300
                        hover:bg-slate-200 dark:hover:bg-white/[0.1]
                        active:scale-[0.97]"
                    aria-label="Open Medrae NSC revision companion"
                >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>NSC</span>
                </button>

                {/* ── PDF chip — icon + word visible on all screen sizes ── */}
                <button
                    type="button"
                    onClick={() => {
                        playSound("tap");
                        if (navigator.vibrate) navigator.vibrate(20);
                        setExportError(null);
                        setExportOpen(true);
                    }}
                    className="shrink-0 snap-start
                        ml-auto flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl
                        text-[12px] md:text-sm font-bold transition-all touch-manipulation
                        bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300
                        hover:bg-slate-200 dark:hover:bg-white/[0.1] active:scale-[0.97]"
                    aria-label="Download unit list as PDF"
                    title="Download unit list as PDF"
                >
                    <FileText className="w-4 h-4" />
                    <span>PDF</span>
                </button>
            </div>

            <CenteredModal
                open={exportOpen}
                onClose={() => setExportOpen(false)}
                title="Download unit list"
                maxWidthClass="max-w-sm"
                maxHeight="80vh"
            >
                <div className="px-4 pt-2 pb-4 space-y-4">
                    <p className="text-[13px] text-slate-600 dark:text-slate-300">
                        Choose which curriculum you want to export.
                    </p>

                    {exportError && (
                        <p
                            role="alert"
                            className="text-[12px] font-semibold text-red-600 dark:text-red-400 leading-snug"
                        >
                            {exportError}
                        </p>
                    )}

                    <div className="grid grid-cols-3 gap-2">
                        {OPTIONS.map(({ value, label }) => {
                            const isBuilding = exporting === value;
                            return (
                                <button
                                    key={value}
                                    type="button"
                                    onClick={() => handleExport(value)}
                                    disabled={!!exporting}
                                    className={`flex flex-col items-center justify-center gap-1.5 h-20 rounded-xl font-bold transition-all
                                        active:scale-[0.97] disabled:opacity-60 touch-manipulation
                                        ${isBuilding
                                            ? "bg-blue-600 text-white"
                                            : "bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/[0.1]"
                                        }`}
                                >
                                    <Download className="w-5 h-5" />
                                    <span className="text-sm">{label}</span>
                                    {isBuilding && <span className="text-[10px] opacity-80">Building…</span>}
                                </button>
                            );
                        })}
                    </div>

                    <button
                        type="button"
                        onClick={() => setExportOpen(false)}
                        disabled={!!exporting}
                        className="w-full h-11 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 text-sm font-bold active:scale-[0.97] transition-transform disabled:opacity-60"
                    >
                        <X className="w-4 h-4 inline mr-1.5" />
                        Cancel
                    </button>
                </div>
            </CenteredModal>
        </>
    );
}