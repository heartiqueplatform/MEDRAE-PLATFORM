// src/pages/contribute/components/ModeStep.tsx

"use client";

import { FolderPlus, PlusCircle, ClipboardCheck } from "lucide-react";
import { playSound } from "@/lib/soundManager";
import type { Mode } from "../types";

interface Props {
    mode: Mode | null;
    onChange: (m: Mode) => void;
}

type Tone = "blue" | "emerald";

interface CardProps {
    selected: boolean;
    tone: Tone;
    icon: React.ReactNode;
    title: string;
    subtitle: string;
    onClick: () => void;
}

/* Soft, borderless selection card */
function ModeCard({ selected, tone, icon, title, subtitle, onClick }: CardProps) {
    const selectedBg =
        tone === "emerald"
            ? "bg-emerald-50 dark:bg-emerald-500/10"
            : "bg-blue-50 dark:bg-blue-500/10";

    const iconTone =
        tone === "emerald"
            ? "text-emerald-600 dark:text-emerald-400"
            : "text-blue-600 dark:text-blue-400";

    return (
        <button
            type="button"
            onClick={onClick}
            className={`w-full text-left rounded-2xl p-4 transition-colors
                ${selected
                    ? selectedBg
                    : "bg-white dark:bg-[#161b22] hover:bg-slate-50 dark:hover:bg-white/[0.04]"
                }`}
            style={{ touchAction: "manipulation" }}
        >
            <div className="flex items-start gap-3">
                <span className={`shrink-0 mt-0.5 ${iconTone}`}>{icon}</span>
                <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-bold text-slate-900 dark:text-white">
                        {title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                        {subtitle}
                    </p>
                </div>
            </div>
        </button>
    );
}

export function ModeStep({ mode, onChange }: Props) {
    const pick = (m: Mode) => {
        playSound("ui-tap");
        onChange(m);
    };

    return (
        <div className="space-y-3">
            <ModeCard
                selected={mode === "existing"}
                tone="blue"
                icon={<FolderPlus className="w-5 h-5" strokeWidth={2.25} />}
                title="Add to an existing unit"
                subtitle="Pick a unit from our library and contribute questions to it."
                onClick={() => pick("existing")}
            />

            <ModeCard
                selected={mode === "new"}
                tone="blue"
                icon={<PlusCircle className="w-5 h-5" strokeWidth={2.25} />}
                title="Create a new unit"
                subtitle="Start a brand new quiz unit with your own questions."
                onClick={() => pick("new")}
            />

            <ModeCard
                selected={mode === "nsc"}
                tone="emerald"
                icon={<ClipboardCheck className="w-5 h-5" strokeWidth={2.25} />}
                title="Add to NSC Checklist"
                subtitle="Internal checklist item. Never appears in MedraeQuizzes."
                onClick={() => pick("nsc")}
            />
        </div>
    );
}