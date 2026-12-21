import { memo } from "react";
import { DrawerRow } from "./DrawerRow";
import type { DrawerSectionDef } from "../types";

export const DrawerSection = memo(({
    section,
    onNavigate,
}: {
    section: DrawerSectionDef;
    onNavigate: (url: string) => void;
}) => (
    <div className="space-y-1">
        <div className="flex items-center gap-2 px-1 py-1">
            <div className="h-1 w-4 rounded-full bg-[#58a6ff]/70" />
            <h3 className="text-[10px] font-bold tracking-[0.18em] text-slate-400 dark:text-[#6e7681]">
                {section.label}
            </h3>
        </div>
        <div className="space-y-0.5">
            {section.items.map((item) => (
                <DrawerRow
                    key={item.title}
                    item={item}
                    tone={item.iconTone || "neutral"}
                    onPress={() => onNavigate(item.url)}
                />
            ))}
        </div>
    </div>
));
DrawerSection.displayName = "DrawerSection";