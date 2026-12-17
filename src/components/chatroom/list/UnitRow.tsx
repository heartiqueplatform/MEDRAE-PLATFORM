// src/components/chatroom/list/UnitRow.tsx
import { memo, useState } from "react";
import { Pin } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Unit, Message } from "../types";
import { fallbackAvatarUrl, initialsOf, ROW_HEIGHT } from "./helpers";

export interface UnitRowProps {
    unit: Unit;
    lastMessage: Message | undefined;
    unread: number;
    isPinned: boolean;
    isActive: boolean;
    variant: "active" | "archived";
    onOpen: (unit: Unit) => void;
    onLongPress: (unit: Unit) => void;
    onContextMenu: (unit: Unit) => void;
    onPressStart: (unit: Unit) => void;
    onPressEnd: () => void;
}

const UnitRow = memo(function UnitRow({
    unit, lastMessage, unread, isPinned, isActive, variant,
    onOpen, onContextMenu, onPressStart, onPressEnd,
}: UnitRowProps) {
    const [imgFailed, setImgFailed] = useState(false);
    const avatarUrl =
        unit.image_url && unit.image_url.trim()
            ? unit.image_url
            : fallbackAvatarUrl(unit.unit_code);
    const showImage = !imgFailed && !!avatarUrl;
    const timeLabel = lastMessage
        ? new Date(lastMessage.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        : null;

    if (variant === "archived") {
        return (
            <div
                onPointerDown={(e) => { if (e.pointerType === "mouse") return; onPressStart(unit); }}
                onPointerUp={onPressEnd} onPointerLeave={onPressEnd} onPointerCancel={onPressEnd}
                onContextMenu={(e) => { e.preventDefault(); onContextMenu(unit); }}
                onClick={() => onOpen(unit)}
                className="group relative flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-gray-50 dark:hover:bg-[#21262d] cursor-pointer transition-all opacity-70 select-none"
                style={{ height: ROW_HEIGHT }}
            >
                <div className="h-16 w-16 rounded-full overflow-hidden bg-gray-100 dark:bg-[#21262d] shrink-0">
                    {showImage ? (
                        <img src={avatarUrl} alt="" className="h-full w-full object-cover"
                            draggable={false} loading="lazy" decoding="async"
                            referrerPolicy="no-referrer" onError={() => setImgFailed(true)} />
                    ) : (
                        <div className="h-full w-full flex items-center justify-center bg-gradient-to-br from-emerald-400 to-teal-500 text-white text-[15px] font-bold">
                            {initialsOf(unit.title)}
                        </div>
                    )}
                </div>
                <div className="flex-1 min-w-0">
                    <p className="text-[12px] font-semibold text-gray-700 dark:text-gray-300 truncate">
                        {unit.title}
                    </p>
                    <p className="text-[10px] text-gray-400 dark:text-gray-500">Long-press for actions</p>
                </div>
            </div>
        );
    }

    return (
        <div
            onPointerDown={(e) => { if (e.pointerType === "mouse") return; onPressStart(unit); }}
            onPointerUp={onPressEnd} onPointerLeave={onPressEnd} onPointerCancel={onPressEnd}
            onContextMenu={(e) => { e.preventDefault(); onContextMenu(unit); }}
            onClick={() => onOpen(unit)}
            className={cn(
                "group relative flex items-center gap-2.5 px-2.5 py-2 rounded-lg cursor-pointer transition-all active:scale-[0.98] select-none",
                isActive
                    ? "bg-gray-100 dark:bg-[#21262d]"
                    : isPinned
                        ? "bg-blue-50/60 dark:bg-blue-500/5 hover:bg-blue-50 dark:hover:bg-blue-500/10"
                        : "hover:bg-gray-50 dark:hover:bg-[#21262d]"
            )}
            style={{ height: ROW_HEIGHT }}
        >
            <div className="relative shrink-0">
                <div className="h-16 w-16 rounded-full overflow-hidden bg-gray-100 dark:bg-[#21262d]">
                    {showImage ? (
                        <img src={avatarUrl} alt="group" className="h-full w-full object-cover"
                            draggable={false} loading="lazy" decoding="async"
                            referrerPolicy="no-referrer" onError={() => setImgFailed(true)} />
                    ) : (
                        <div className="h-full w-full flex items-center justify-center bg-gradient-to-br from-emerald-400 to-teal-500 text-white text-[15px] font-bold">
                            {initialsOf(unit.title)}
                        </div>
                    )}
                </div>
                <div className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-white dark:ring-[#161b22] bg-emerald-500" />
                {isPinned && (
                    <div className="absolute -top-1 -left-1 h-6 w-6 rounded-full bg-blue-500 flex items-center justify-center ring-2 ring-white dark:ring-[#161b22]">
                        <Pin size={12} className="text-white fill-white" strokeWidth={2.5} />
                    </div>
                )}
            </div>
            <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2 mb-0.5">
                    <h3 title={unit.title} className="font-semibold text-[12.5px] text-gray-800 dark:text-gray-200 truncate">
                        {unit.title}
                    </h3>
                    {timeLabel && (
                        <span className="text-[9.5px] font-medium text-gray-400 dark:text-gray-500 shrink-0">
                            {timeLabel}
                        </span>
                    )}
                </div>
                <div className="flex items-center justify-between gap-2 min-w-0">
                    <p className="text-[10.5px] text-gray-500 dark:text-gray-400 truncate leading-none min-w-0 flex-1">
                        {lastMessage ? (
                            <>
                                <span className="font-semibold text-gray-700 dark:text-gray-300 mr-1">
                                    {lastMessage.sender_name?.split(" ")[0]}:
                                </span>
                                {lastMessage.content}
                            </>
                        ) : "No messages yet"}
                    </p>
                    {unread > 0 && (
                        <div className="bg-gray-800 dark:bg-[#21262d] text-white text-[9.5px] font-semibold h-4 min-w-[16px] px-1.5 rounded-full flex items-center justify-center shrink-0">
                            {unread}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
});

export default UnitRow;