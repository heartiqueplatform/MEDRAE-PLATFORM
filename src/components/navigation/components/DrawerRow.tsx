import { memo } from "react";
import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ICON_TONE_STYLES } from "../constants";
import type { DrawerItem, IconTone } from "../types";

export const DrawerRow = memo(({
    item,
    tone,
    onPress,
}: {
    item: DrawerItem;
    tone: IconTone;
    onPress: () => void;
}) => {
    const styles = ICON_TONE_STYLES[tone];
    const hasBadge = item.badge !== undefined && item.badge !== null && item.badge !== "";
    return (
        <button
            onClick={onPress}
            className="group flex w-full items-center gap-3 rounded-xl px-2.5 py-1 text-left transition-colors hover:bg-slate-100 active:bg-slate-200 dark:hover:bg-[#161b22] dark:active:bg-[#21262d]"
            style={{ touchAction: "manipulation", WebkitTapHighlightColor: "transparent" }}
        >
            <div className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full ${styles.box} transition-transform group-active:scale-95`}>
                <item.icon className={`h-[18px] w-[18px] ${styles.icon}`} strokeWidth={2.3} />
            </div>
            <span className="flex-1 text-[13.5px] font-semibold text-slate-700 dark:text-[#c9d1d9] truncate">
                {item.title}
            </span>
            {hasBadge && (
                <Badge variant="secondary" className="ml-1 h-[20px] px-1.5 text-[10px] font-bold rounded-full bg-blue-500/15 text-blue-600 dark:text-[#58a6ff] flex-shrink-0 border-0">
                    {item.badge}
                </Badge>
            )}
            <ChevronRight className="h-4 w-4 text-slate-300 dark:text-[#6e7681] flex-shrink-0" />
        </button>
    );
});
DrawerRow.displayName = "DrawerRow";