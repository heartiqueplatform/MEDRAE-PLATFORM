import * as React from "react";
import { cn } from "@/lib/utils";

type SwitchRowProps = {
    checked: boolean;
    onCheckedChange: (v: boolean) => void;
    label: React.ReactNode;
    icon?: React.ReactNode;
    className?: string;
    disabled?: boolean;
};

export function SwitchRow({
    checked, onCheckedChange, label, icon, className, disabled,
}: SwitchRowProps) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            disabled={disabled}
            onClick={() => onCheckedChange(!checked)}
            className={cn(
                "w-full flex items-center justify-between gap-3 rounded-2xl",
                "bg-muted/40 px-4 py-3",
                "transition-colors active:bg-muted/60",
                "outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-0",
                "disabled:opacity-50 disabled:cursor-not-allowed",
                className,
            )}
        >
            <span className="flex items-center gap-2 text-sm font-medium min-w-0">
                {icon}
                <span className="truncate">{label}</span>
            </span>

            {/* Track */}
            <span
                aria-hidden
                className={cn(
                    "relative inline-flex shrink-0 h-6 w-10 items-center rounded-full",
                    "transition-colors duration-200",
                    "ring-1 ring-inset",
                    checked
                        ? "bg-primary ring-primary/60"
                        : "bg-slate-300/90 ring-slate-400/40 dark:bg-slate-600/70 dark:ring-slate-500/50",
                )}
            >
                {/* Knob */}
                <span
                    className={cn(
                        "pointer-events-none absolute top-0.5 left-0.5 h-5 w-5 rounded-full",
                        "bg-white shadow-[0_1px_2px_rgba(0,0,0,0.25)]",
                        "ring-1 ring-black/5",
                        "transition-transform duration-200 ease-out",
                        checked && "translate-x-[18px]",
                    )}
                />
            </span>
        </button>
    );
}