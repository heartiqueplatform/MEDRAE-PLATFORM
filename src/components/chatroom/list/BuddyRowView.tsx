// src/components/chatroom/list/BuddyRowView.tsx
import { memo, useRef, useState, useCallback, useEffect } from "react";
import { GraduationCap, MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { haptic } from "@/lib/haptics";
import type { BuddyRow } from "../useBuddies";
import { initialsOfPerson, BUDDY_ROW_HEIGHT } from "./helpers";
import { LONG_PRESS_MS } from "../types";

export interface BuddyRowViewProps {
    buddy: BuddyRow;
    isActive: boolean;
    isSuggestion: boolean;
    onTap: (b: BuddyRow) => void;
    onLongPress?: (b: BuddyRow) => void;
    onContextMenu?: (b: BuddyRow) => void;
}

const BuddyRowView = memo(function BuddyRowView({
    buddy, isActive, isSuggestion, onTap, onLongPress, onContextMenu,
}: BuddyRowViewProps) {
    const [imgFailed, setImgFailed] = useState(false);
    const showImg = !!buddy.avatar_url && !imgFailed;

    const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const longPressFiredRef = useRef(false);

    useEffect(() => () => {
        if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    }, []);

    const startLongPress = useCallback(() => {
        if (!onLongPress) return;
        longPressFiredRef.current = false;
        if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = setTimeout(() => {
            longPressFiredRef.current = true;
            try { haptic(20); } catch { /* ignore */ }
            onLongPress(buddy);
        }, LONG_PRESS_MS);
    }, [buddy, onLongPress]);

    const cancelLongPress = useCallback(() => {
        if (longPressTimerRef.current) {
            clearTimeout(longPressTimerRef.current);
            longPressTimerRef.current = null;
        }
    }, []);

    const handleClick = useCallback(() => {
        if (longPressFiredRef.current) {
            longPressFiredRef.current = false;
            return;
        }
        try { haptic(15); } catch { /* ignore */ }
        onTap(buddy);
    }, [buddy, onTap]);

    const handleContextMenu = useCallback((e: React.MouseEvent) => {
        if (!onContextMenu) return;
        e.preventDefault();
        if (longPressFiredRef.current) {
            longPressFiredRef.current = false;
            return;
        }
        try { haptic(15); } catch { /* ignore */ }
        onContextMenu(buddy);
    }, [buddy, onContextMenu]);

    const handleMore = useCallback((e: React.MouseEvent) => {
        e.stopPropagation();
        try { haptic(15); } catch { /* ignore */ }
        if (onLongPress) onLongPress(buddy);
    }, [buddy, onLongPress]);

    const ts = buddy.last_message_at ? new Date(buddy.last_message_at) : null;
    const timeLabel = ts
        ? (ts.toDateString() === new Date().toDateString()
            ? ts.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
            : ts.toLocaleDateString([], { month: "short", day: "numeric" }))
        : null;

    return (
        <div
            onClick={handleClick}
            onPointerDown={(e) => {
                if (e.pointerType === "mouse") return;
                startLongPress();
            }}
            onPointerUp={cancelLongPress}
            onPointerLeave={cancelLongPress}
            onPointerCancel={cancelLongPress}
            onContextMenu={handleContextMenu}
            className={cn(
                "group w-full text-left flex items-center gap-3 px-2.5 rounded-lg cursor-pointer transition-all active:scale-[0.98] select-none",
                isActive
                    ? "bg-gray-100 dark:bg-[#21262d]"
                    : "hover:bg-gray-50 dark:hover:bg-[#21262d]"
            )}
            style={{ height: BUDDY_ROW_HEIGHT }}
            role="button"
            tabIndex={0}
        >
            <div className="relative shrink-0">
                <div className="h-12 w-12 rounded-full overflow-hidden bg-gray-100 dark:bg-[#21262d]">
                    {showImg ? (
                        <img src={buddy.avatar_url!} alt={buddy.name}
                            className="h-full w-full object-cover"
                            draggable={false} loading="lazy" decoding="async"
                            referrerPolicy="no-referrer" onError={() => setImgFailed(true)} />
                    ) : (
                        <div className="h-full w-full flex items-center justify-center bg-gradient-to-br from-emerald-400 to-teal-500 text-white text-[13px] font-bold">
                            {initialsOfPerson(buddy.name)}
                        </div>
                    )}
                </div>
                {buddy.unread_count > 0 && (
                    <div className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-emerald-500 text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-[#161b22]">
                        {buddy.unread_count > 99 ? "99+" : buddy.unread_count}
                    </div>
                )}
            </div>

            <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                    <h3 title={buddy.name} className="font-semibold text-[13px] text-gray-800 dark:text-gray-200 truncate">
                        {buddy.name}
                    </h3>
                    {timeLabel && (
                        <span className="text-[9.5px] font-medium text-gray-400 dark:text-gray-500 shrink-0">
                            {timeLabel}
                        </span>
                    )}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                    {isSuggestion ? (
                        <>
                            {buddy.same_institution && (
                                <span className="inline-flex items-center gap-0.5 text-[9.5px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                                    <GraduationCap size={10} /> Same institution
                                </span>
                            )}
                            {!buddy.same_institution && (
                                <span className="text-[10.5px] text-gray-500 dark:text-gray-400 truncate">
                                    Tap to start chatting
                                </span>
                            )}
                        </>
                    ) : (
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate leading-tight">
                            {buddy.last_message_preview || "Say hi 👋"}
                        </p>
                    )}
                </div>
            </div>

            {/* More-options button — reveals on hover (desktop) and is always
                visible on touch devices. Tap → profile modal. Replaces the
                "long-press for profile" hint text — cleaner on both platforms. */}
            {onLongPress && (
                <button
                    onClick={handleMore}
                    aria-label={`More options for ${buddy.name}`}
                    className={cn(
                        "shrink-0 h-8 w-8 rounded-full flex items-center justify-center transition-all",
                        "text-gray-400 dark:text-gray-500",
                        "hover:bg-gray-200 dark:hover:bg-[#30363d] hover:text-gray-700 dark:hover:text-gray-200",
                        "active:scale-90",
                        // Hidden by default on desktop; revealed on row hover.
                        // Always visible on touch devices (via pointer-coarse media).
                        "opacity-0 group-hover:opacity-100 focus:opacity-100",
                        "[@media(pointer:coarse)]:opacity-100"
                    )}
                    style={{ touchAction: "manipulation" }}
                >
                    <MoreHorizontal size={16} />
                </button>
            )}
        </div>
    );
});

export default BuddyRowView;