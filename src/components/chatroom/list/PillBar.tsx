// src/components/chatroom/list/PillBar.tsx
import { cn } from "@/lib/utils";
import { haptic } from "@/lib/haptics";

export type ChatTab = "buddies" | "units" | "all";

export interface PillBarProps {
    active: ChatTab;
    onChange: (tab: ChatTab) => void;
    buddyCount: number;
    unitCount: number;
}

export default function PillBar({ active, onChange, buddyCount, unitCount }: PillBarProps) {
    const tabs: Array<{ id: ChatTab; label: string; count: number }> = [
        { id: "buddies", label: "Buddies", count: buddyCount },
        { id: "units", label: "Units", count: unitCount },
        { id: "all", label: "All", count: buddyCount + unitCount },
    ];
    return (
        <div
            className="shrink-0 px-3 pb-2 bg-white dark:bg-[#161b22] overflow-x-auto
                       [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
            style={{ WebkitOverflowScrolling: "touch" }}
        >
            <div className="inline-flex items-center gap-1.5 min-w-max">
                {tabs.map((t) => {
                    const isActive = active === t.id;
                    return (
                        <button
                            key={t.id}
                            onClick={() => { try { haptic(10); } catch { } onChange(t.id); }}
                            className={cn(
                                "h-8 px-3.5 rounded-full text-[12px] font-semibold",
                                "flex items-center gap-1.5 whitespace-nowrap",
                                "transition-all active:scale-95",
                                isActive
                                    ? "bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                                    : "bg-gray-100 dark:bg-[#21262d] text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-[#30363d]"
                            )}
                        >
                            {t.label}
                            <span
                                className={cn(
                                    "text-[10px] font-medium tabular-nums",
                                    isActive ? "opacity-90" : "opacity-60"
                                )}
                            >
                                {t.count}
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}