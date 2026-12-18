// src/components/chatroom/MessageItem.tsx
// ─────────────────────────────────────────────────────────────
// One DM message.
//   • Desktop hover → floating pill above the bubble (with grace timer)
//   • Phone long-press → same pill
//   • Swipe right on bubble → reply (phone only)
//   • Tick: single grey Check = sent · double blue Check = read
//   • Bubble corner "tag" applied on BOTH top corners for every message
//   • Pill (tag) shows on BOTH sides: own msgs get Edit + Delete + Reply;
//     incoming msgs get Reply.
// ─────────────────────────────────────────────────────────────
import { useState, useRef, useEffect } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
    CornerUpLeft, Edit2, Trash2, Check,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { haptic } from "@/lib/haptics";
import type { DMMessage } from "./types";
import EditedOriginal from "./EditedOriginal";

const SWIPE_REPLY_THRESHOLD = 60;
const LONG_PRESS_PILL_MS = 400;
const HOVER_GRACE_MS = 250;

const safeHaptic = (pattern: number | number[]) => {
    try { haptic(pattern as any); } catch { /* ignore */ }
};

function initials(name: string | null | undefined): string {
    const n = (name || "?").trim();
    if (!n) return "?";
    const parts = n.split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
}

export type MessageTickState = "sent" | "read";

export interface MessageItemProps {
    msg: DMMessage;
    isMe: boolean;
    isEditing: boolean;
    isSelected: boolean;
    selectMode: boolean;
    canEdit: boolean;
    canDelete: boolean;
    wasEdited: boolean;
    original: DMMessage | null;
    other: { user_id: string; name: string; avatar_url: string | null };
    showImg: boolean;
    editInputRef: React.RefObject<HTMLInputElement | null>;
    editText: string;
    onEditTextChange: (v: string) => void;
    onSaveEdit: () => void;
    onCancelEdit: () => void;
    onStartEdit: (msg: DMMessage) => void;
    onStartReply: (msg: DMMessage) => void;
    onDelete: (msg: DMMessage) => void;
    onToggleSelect: (id: number) => void;
    onLongPressStart: (msg: DMMessage) => void;
    onLongPressCancel: () => void;
    onInitiateReplySwipe: () => void;
    tickState?: MessageTickState;
}

// ── SMART BUBBLE STYLES ───────────────────────────────────────
// Own bubble: brand blue in light mode, glassy slate in dark.
// Never a black slab in light, never a white slab in dark.
const BUBBLE_ME =
    "bg-primary text-primary-foreground " +
    "dark:bg-white/10 dark:text-gray-100 dark:ring-1 dark:ring-white/10";

const BUBBLE_THEM =
    "bg-white text-gray-800 ring-1 ring-gray-100 " +
    "dark:bg-[#161b22] dark:text-gray-200 dark:ring-white/5";

const PILL_SURFACE =
    "bg-white ring-1 ring-gray-200 shadow-lg " +
    "dark:bg-[#21262d] dark:ring-white/10";

const PILL_BTN =
    "h-7 w-7 rounded-full flex items-center justify-center transition-all active:scale-90 " +
    "text-gray-500 hover:text-gray-800 hover:bg-gray-100 " +
    "dark:text-gray-400 dark:hover:text-gray-100 dark:hover:bg-[#30363d]";

const PILL_BTN_DANGER =
    "h-7 w-7 rounded-full flex items-center justify-center transition-all active:scale-90 " +
    "text-gray-500 hover:text-rose-600 hover:bg-rose-50 " +
    "dark:text-gray-400 dark:hover:text-rose-400 dark:hover:bg-rose-500/10";

export default function MessageItem({
    msg, isMe, isEditing, isSelected, selectMode, canEdit, canDelete,
    wasEdited, original, other, showImg, editInputRef, editText,
    onEditTextChange, onSaveEdit, onCancelEdit, onStartEdit, onStartReply,
    onDelete, onToggleSelect, onLongPressStart, onLongPressCancel,
    onInitiateReplySwipe, tickState = "sent",
}: MessageItemProps) {
    const [hovered, setHovered] = useState(false);
    const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const [pillOpen, setPillOpen] = useState(false);

    const [swipeX, setSwipeX] = useState(0);
    const swipeStartXRef = useRef<number | null>(null);
    const swipeActiveRef = useRef(false);
    const swipeVibratedRef = useRef(false);

    const pillTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        setPillOpen(false);
        setHovered(false);
    }, [msg.id]);

    useEffect(() => {
        if (!pillOpen) return;
        const close = () => setPillOpen(false);
        const t = window.setTimeout(() => {
            document.addEventListener("pointerdown", close, { once: true });
        }, 50);
        return () => {
            window.clearTimeout(t);
            document.removeEventListener("pointerdown", close);
        };
    }, [pillOpen]);

    useEffect(() => () => {
        if (pillTimerRef.current) clearTimeout(pillTimerRef.current);
        if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    }, []);

    const handleEnter = () => {
        if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
        setHovered(true);
    };
    const handleLeave = () => {
        if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
        hoverTimerRef.current = setTimeout(() => setHovered(false), HOVER_GRACE_MS);
    };

    const onBubblePointerDown = (e: React.PointerEvent) => {
        if (selectMode) return;
        if (e.pointerType === "mouse") return;
        swipeStartXRef.current = e.clientX;
        swipeActiveRef.current = true;
        swipeVibratedRef.current = false;
    };

    const onBubblePointerMove = (e: React.PointerEvent) => {
        if (!swipeActiveRef.current || swipeStartXRef.current === null) return;
        if (selectMode) return;
        const dx = e.clientX - swipeStartXRef.current;
        if (dx > 0) {
            setSwipeX(Math.min(dx, SWIPE_REPLY_THRESHOLD + 20));
            if (dx >= SWIPE_REPLY_THRESHOLD && !swipeVibratedRef.current) {
                swipeVibratedRef.current = true;
                safeHaptic(15);
            }
        }
    };

    const onBubblePointerUp = () => {
        if (swipeActiveRef.current) {
            const dx = swipeX;
            if (dx >= SWIPE_REPLY_THRESHOLD) {
                safeHaptic(20);
                onInitiateReplySwipe();
            }
            setSwipeX(0);
            swipeStartXRef.current = null;
            swipeActiveRef.current = false;
            swipeVibratedRef.current = false;
        }
    };

    const onRowClick = (e: React.MouseEvent) => {
        if (selectMode) {
            e.stopPropagation();
            onToggleSelect(msg.id);
            return;
        }
    };

    const onRowPointerDown = (e: React.PointerEvent) => {
        if (selectMode) return;
        if (e.pointerType === "mouse") return;
        if (pillTimerRef.current) clearTimeout(pillTimerRef.current);
        pillTimerRef.current = setTimeout(() => {
            setPillOpen(true);
            safeHaptic(15);
        }, LONG_PRESS_PILL_MS);
        onLongPressStart(msg);
    };

    const onRowPointerUp = () => {
        if (pillTimerRef.current) {
            clearTimeout(pillTimerRef.current);
            pillTimerRef.current = null;
        }
        onLongPressCancel();
    };

    // Bubble shape: tag corner applied on BOTH top corners, same for every
    // message (one message or many, me or them).
    const bubbleClasses = cn(
        "px-4 py-2.5 rounded-2xl text-[13px] leading-relaxed transition-transform",
        "rounded-tl-none rounded-tr-none",
        isMe ? BUBBLE_ME : BUBBLE_THEM
    );

    const swipeArrowOpacity = Math.min(swipeX / SWIPE_REPLY_THRESHOLD, 1);
    const swipeArrowScale = 0.6 + Math.min(swipeX / SWIPE_REPLY_THRESHOLD, 1) * 0.6;

    const showPill = hovered || pillOpen;
    const pillVisible = showPill && !selectMode && !isEditing && !msg.deleted;

    const ownHasEdit = isMe && canEdit;
    const ownHasDelete = isMe && canDelete;
    const canReply = true;

    const hasAnyAction = ownHasEdit || ownHasDelete || canReply;

    return (
        <div
            className={cn(
                "flex items-end gap-2 relative",
                isMe ? "flex-row-reverse" : "flex-row",
                isSelected && "bg-blue-50/60 dark:bg-blue-500/10 rounded-xl -mx-2 px-2"
            )}
            onPointerDown={onRowPointerDown}
            onPointerUp={onRowPointerUp}
            onPointerLeave={onRowPointerUp}
            onPointerCancel={onRowPointerUp}
            onClick={onRowClick}
        >
            {/* Swipe-to-reply arrow */}
            {swipeX > 0 && (
                <div
                    className="absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none z-10"
                    style={{
                        opacity: swipeArrowOpacity,
                        transform: `scale(${swipeArrowScale}) translateY(-50%)`,
                    }}
                >
                    <div className={cn(
                        "h-9 w-9 rounded-full flex items-center justify-center",
                        swipeX >= SWIPE_REPLY_THRESHOLD
                            ? "bg-emerald-500 text-white"
                            : "bg-gray-200 dark:bg-[#30363d] text-gray-600 dark:text-gray-300"
                    )}>
                        <CornerUpLeft size={16} />
                    </div>
                </div>
            )}

            {/* Selection checkbox */}
            {selectMode && (
                <div className="shrink-0 mb-2 z-20">
                    <div className={cn(
                        "h-5 w-5 rounded-full flex items-center justify-center transition-all",
                        isSelected
                            ? "bg-blue-500 text-white"
                            : "border-2 border-gray-300 dark:border-gray-600"
                    )}>
                        {isSelected && <Check size={12} strokeWidth={3} />}
                    </div>
                </div>
            )}

            {!isMe && !selectMode && (
                <Avatar className="h-10 w-10 shrink-0">
                    {showImg ? (
                        <img src={other.avatar_url!} alt={other.name}
                            className="h-full w-full object-cover" />
                    ) : (
                        <AvatarFallback className="bg-gray-200 dark:bg-white/10 text-gray-600 dark:text-gray-300 text-xs font-semibold">
                            {initials(other.name)}
                        </AvatarFallback>
                    )}
                </Avatar>
            )}

            {/* Bubble column */}
            <div className={cn("flex flex-col max-w-[78%] relative", isMe ? "items-end" : "items-start")}>
                <div
                    className="relative"
                    onMouseEnter={handleEnter}
                    onMouseLeave={handleLeave}
                >
                    {/* ── FLOATING PILL (TAG) ─────────────────── */}
                    {hasAnyAction && (
                        <div
                            className={cn(
                                "absolute -top-1 z-30 flex items-center gap-0.5 p-0.5 rounded-full",
                                PILL_SURFACE,
                                "transition-opacity duration-150 ease-out",
                                isMe ? "right-2 -translate-y-full" : "left-2 -translate-y-full",
                                pillVisible
                                    ? "opacity-100 pointer-events-auto"
                                    : "opacity-0 pointer-events-none"
                            )}
                            onClick={(e) => e.stopPropagation()}
                            onMouseEnter={handleEnter}
                            onMouseLeave={handleLeave}
                        >
                            {ownHasEdit && (
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setPillOpen(false);
                                        onStartEdit(msg);
                                    }}
                                    className={PILL_BTN}
                                    title="Edit message"
                                    aria-label="Edit message"
                                >
                                    <Edit2 size={13} strokeWidth={2.2} />
                                </button>
                            )}
                            {ownHasDelete && (
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setPillOpen(false);
                                        onDelete(msg);
                                    }}
                                    className={PILL_BTN_DANGER}
                                    title="Delete message"
                                    aria-label="Delete message"
                                >
                                    <Trash2 size={13} strokeWidth={2.2} />
                                </button>
                            )}
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setPillOpen(false);
                                    onStartReply(msg);
                                }}
                                className={PILL_BTN}
                                title="Reply"
                                aria-label="Reply"
                            >
                                <CornerUpLeft size={13} strokeWidth={2.2} />
                            </button>
                        </div>
                    )}

                    {/* ── THE BUBBLE ────────────────────────────── */}
                    <div
                        onPointerDown={onBubblePointerDown}
                        onPointerMove={onBubblePointerMove}
                        onPointerUp={onBubblePointerUp}
                        onPointerLeave={onBubblePointerUp}
                        onPointerCancel={onBubblePointerUp}
                        style={{
                            transform: `translateX(${swipeX}px)`,
                            transition: swipeActiveRef.current ? "none" : "transform 180ms ease-out",
                            touchAction: "pan-y",
                        }}
                        className={bubbleClasses}
                    >
                        {msg.reply_to_id && !isEditing && !msg.deleted && (
                            <div className={cn(
                                "mb-2 p-2 rounded-lg text-[10px] font-medium truncate",
                                isMe
                                    ? "bg-black/10 text-primary-foreground/80 dark:bg-white/10 dark:text-white/80"
                                    : "bg-gray-50 text-gray-500 dark:bg-white/5 dark:text-gray-400"
                            )}>
                                <span className="block opacity-70 mb-0.5">
                                    {isMe ? "You" : other.name} replied
                                </span>
                                "{original?.content || "Referenced message"}"
                            </div>
                        )}

                        {isEditing ? (
                            <div className="space-y-2">
                                <input
                                    ref={editInputRef}
                                    type="text"
                                    value={editText}
                                    onChange={(e) => onEditTextChange(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter") onSaveEdit();
                                        if (e.key === "Escape") onCancelEdit();
                                    }}
                                    className={cn(
                                        "w-full px-2 py-1 rounded-lg text-[13px] outline-none",
                                        isMe
                                            ? "bg-black/10 text-primary-foreground placeholder:text-primary-foreground/50 dark:bg-white/10 dark:text-white dark:placeholder:text-white/40"
                                            : "bg-gray-100 text-gray-800 dark:bg-white/5 dark:text-gray-200"
                                    )}
                                />
                                <div className="flex items-center gap-1.5 justify-end">
                                    <button
                                        onClick={onCancelEdit}
                                        className={cn(
                                            "h-7 px-2.5 rounded-md text-[10.5px] font-semibold",
                                            isMe
                                                ? "bg-black/10 text-primary-foreground/80 hover:bg-black/15 dark:bg-white/10 dark:text-white/80 dark:hover:bg-white/20"
                                                : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-white/5 dark:text-gray-400 dark:hover:bg-white/10"
                                        )}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        onClick={onSaveEdit}
                                        disabled={!editText.trim() || editText.trim() === msg.content}
                                        className={cn(
                                            "h-7 px-2.5 rounded-md text-[10.5px] font-semibold disabled:opacity-40",
                                            isMe
                                                ? "bg-white text-primary hover:bg-white/90 dark:bg-white/15 dark:text-white dark:hover:bg-white/20"
                                                : "bg-primary text-primary-foreground hover:bg-primary/90"
                                        )}
                                    >
                                        Save
                                    </button>
                                </div>
                            </div>
                        ) : msg.deleted ? (
                            <p className="italic opacity-60 text-[12.5px]">
                                This message was deleted
                            </p>
                        ) : (
                            <>
                                {wasEdited && (
                                    <EditedOriginal
                                        content={msg.content}
                                        originalContent={msg.original_content!}
                                        isMe={isMe}
                                    />
                                )}
                                <p className="whitespace-pre-wrap">{msg.content}</p>
                            </>
                        )}

                        <div className={cn(
                            "mt-1 flex items-center justify-end gap-1 text-[9px] font-medium",
                            isMe ? "opacity-70" : "opacity-50"
                        )}>
                            {wasEdited && !msg.deleted && (
                                <span className="italic mr-1">edited</span>
                            )}
                            {new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            {isMe && !msg.deleted && (
                                tickState === "read" ? (
                                    <DoubleCheck className="h-3 w-3 text-sky-400" />
                                ) : (
                                    <Check className="h-2.5 w-2.5" />
                                )
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

function DoubleCheck({ className }: { className?: string }) {
    return (
        <svg
            viewBox="0 0 18 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={className}
            aria-hidden="true"
        >
            <polyline points="1,6 4,9 10,3" />
            <polyline points="7,6 10,9 16,3" />
        </svg>
    );
}