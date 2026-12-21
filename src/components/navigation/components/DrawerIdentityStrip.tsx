import { ICON_TONE_STYLES } from "../constants";
import type { DrawerItem, IconTone } from "../types";

export function DrawerIdentityStrip({
    items,
    onNavigate,
}: {
    items: DrawerItem[];
    onNavigate: (url: string) => void;
}) {
    return (
        <div className="-mx-3.5 px-3.5">
            <div className="flex items-center gap-2 px-1 pb-2">
                <div className="h-1 w-4 rounded-full bg-[#58a6ff]/70" />
                <h3 className="text-[10px] font-bold tracking-[0.18em] text-slate-400 dark:text-[#6e7681]">
                    Quick Access
                </h3>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1 custom-scrollbar" style={{ touchAction: "pan-x", WebkitOverflowScrolling: "touch" }}>
                {items.map((item) => {
                    const styles = ICON_TONE_STYLES[(item.iconTone || "neutral") as IconTone];
                    const isPremium = item.highlight === "premium";
                    const isUpgrade = item.highlight === "upgrade";
                    return (
                        <button
                            key={item.title}
                            onClick={() => onNavigate(item.url)}
                            className="flex-shrink-0 flex flex-col items-center gap-1.5 w-[72px] active:scale-95 transition-transform"
                            style={{ touchAction: "manipulation", WebkitTapHighlightColor: "transparent" }}
                        >
                            <div className={`relative flex h-11 w-11 items-center justify-center rounded-2xl ${styles.box} ${isPremium ? "ring-2 ring-amber-300/60" : ""} ${isUpgrade ? "ring-2 ring-[#58a6ff]/50" : ""}`}>
                                <item.icon className={`h-5 w-5 ${styles.icon}`} strokeWidth={2.3} />
                                {isPremium && (
                                    <span className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-gradient-to-br from-yellow-200 to-amber-400 shadow-sm shadow-amber-500/60" />
                                )}
                            </div>
                            <span className={`text-[10px] font-bold truncate w-full text-center ${isPremium ? "text-amber-500 dark:text-amber-300" : isUpgrade ? "text-[#58a6ff]" : "text-slate-700 dark:text-[#c9d1d9]"}`}>
                                {item.title}
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}