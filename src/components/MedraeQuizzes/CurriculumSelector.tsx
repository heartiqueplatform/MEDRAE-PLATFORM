import React, { useState } from "react";
import { FileText, Download, X } from "lucide-react";
import { playSound } from "@/lib/soundManager";
import { CenteredModal } from "@/components/ui/CenteredModal";
import type { Curriculum, PaperData } from "@/hooks/useUnits";
import { exportUnitsPdf } from "@/lib/exportUnitsPdf";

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
    const [exportOpen, setExportOpen] = useState(false);
    const [exporting, setExporting] = useState<Curriculum | null>(null);

    const handleExport = async (choice: Curriculum) => {
        playSound("tap");
        if (navigator.vibrate) navigator.vibrate(20);
        setExporting(choice);
        try {
            await exportUnitsPdf(papers, choice);
        } finally {
            setExporting(null);
            setExportOpen(false);
        }
    };

    return (
        <>
            <div className="flex gap-2 px-4 md:px-0 pt-2 items-stretch">
                {OPTIONS.map(({ value, label }) => {
                    const isActive = curriculum === value;
                    return (
                        <button
                            key={value}
                            onClick={() => onChange(value)}
                            aria-pressed={isActive}
                            className={`flex-1 sm:flex-none sm:min-w-[80px] px-4 py-2.5 rounded-xl text-[12px] md:text-sm font-bold transition-all touch-manipulation
                ${isActive
                                    ? "bg-blue-600 text-white shadow-sm shadow-blue-500/30"
                                    : "bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/[0.1]"
                                }`}
                        >
                            {label}
                        </button>
                    );
                })}

                <button
                    onClick={() => {
                        playSound("tap");
                        if (navigator.vibrate) navigator.vibrate(20);
                        setExportOpen(true);
                    }}
                    className="ml-auto flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl
                     text-[12px] md:text-sm font-bold transition-all touch-manipulation
                     bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300
                     hover:bg-slate-200 dark:hover:bg-white/[0.1] active:scale-[0.97]"
                    aria-label="Download unit list as PDF"
                    title="Download unit list as PDF"
                >
                    <FileText className="w-4 h-4" />
                    <span className="hidden sm:inline">PDF</span>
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

                    <div className="grid grid-cols-3 gap-2">
                        {OPTIONS.map(({ value, label }) => {
                            const isBuilding = exporting === value;
                            return (
                                <button
                                    key={value}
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