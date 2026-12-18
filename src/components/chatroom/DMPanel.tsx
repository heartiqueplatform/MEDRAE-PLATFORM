// src/components/chatroom/DMPanel.tsx
// ─────────────────────────────────────────────────────────────
// 1:1 DM thread panel — shell + timeline + composer.
// Message rendering is in ./MessageItem.tsx.
// ─────────────────────────────────────────────────────────────
import { useState, useRef, useEffect, useLayoutEffect, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
    Send, X, MessageCircle, Plus, ChevronLeft, Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { haptic } from "@/lib/haptics";
import type {
    DMTimelineItem, DMThreadSummary, DMMessage,
    InteractionTemplate, InteractionType,
} from "./types";
import InteractionCard from "./InteractionCard";
import InteractionLauncher from "./InteractionLauncher";
import MessageItem from "./MessageItem";
import type { InteractionMode } from "./interactionConfig";
import type { QuestionSnapshot, ChallengeSnapshot } from "./dmHooks";
import { FollowButton } from "@/components/FollowButton";

const EDIT_WINDOW_MS = 5 * 60 * 1000;
const LONG_PRESS_MS = 500;

interface Props {
    thread: DMThreadSummary | null;
    timeline: DMTimelineItem[];
    currentUserId: string;
    templates: InteractionTemplate[];
    onBack: () => void;
    onClose?: () => void;
    onSend: (threadId: string, content: string, replyToId?: number | null) => void;
    onSendInteraction: (args: {
        threadId: string;
        recipientId: string;
        type: InteractionType;
        templateId: number | null;
        templatePayload: Record<string, unknown>;
        mode: InteractionMode;
        userFields?: Record<string, string>;
        note?: string;
    }) => void;
    onRespond: (id: number, response: Record<string, unknown>) => void;
    onDismiss: (id: number) => void;
    onEdit?: (threadId: string, messageId: number, newContent: string) => void;
    onDelete?: (threadId: string, messageId: number) => void;
    loading?: boolean;
    /** Get the tick state for a message ("sent" or "read"). */
    getMessageTickState?: (threadId: string, messageId: number) => "sent" | "read";
    fetchRandomQuestion: () => Promise<QuestionSnapshot | null>;
    fetchRandomChallenge: () => Promise<ChallengeSnapshot | null>;
    onSendQuestion: (snapshot: QuestionSnapshot, note?: string) => Promise<void> | void;
    onSendChallenge: (snapshot: ChallengeSnapshot, note?: string) => Promise<void> | void;
}

function initials(name: string | null | undefined): string {
    const n = (name || "?").trim();
    if (!n) return "?";
    const parts = n.split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
}

const safeHaptic = (pattern: number | number[]) => {
    try { haptic(pattern as any); } catch { /* ignore */ }
};

export default function DMPanel({
    thread, timeline, currentUserId, templates,
    onBack, onClose,
    onSend, onSendInteraction, onRespond, onDismiss, onEdit, onDelete,
    loading = false,
    getMessageTickState,
    fetchRandomQuestion, fetchRandomChallenge,
    onSendQuestion, onSendChallenge,
}: Props) {
    const [input, setInput] = useState("");
    const [launcherOpen, setLauncherOpen] = useState(false);
    const [replyingTo, setReplyingTo] = useState<DMMessage | null>(null);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [editText, setEditText] = useState("");
    const [imgFailed, setImgFailed] = useState(false);
    const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
    const selectMode = selectedIds.size > 0;

    const endRef = useRef<HTMLDivElement | null>(null);
    const scrollRef = useRef<HTMLDivElement | null>(null);
    const editInputRef = useRef<HTMLInputElement | null>(null);

    const atBottomRef = useRef(true);
    const didInitialScrollRef = useRef(false);
    const scrolledThreadIdRef = useRef<string | null>(null);
    const prevLengthRef = useRef<number>(timeline.length);

    useEffect(() => {
        setSelectedIds(new Set());
    }, [thread?.thread.id]);

    useEffect(() => { setImgFailed(false); }, [thread?.thread.id]);

    useEffect(() => {
        if (editingId !== null && editInputRef.current) {
            editInputRef.current.focus();
            const len = editInputRef.current.value.length;
            editInputRef.current.setSelectionRange(len, len);
        }
    }, [editingId]);

    const onScroll = useCallback(() => {
        const el = scrollRef.current;
        if (!el) return;
        const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        atBottomRef.current = nearBottom;
    }, []);

    useLayoutEffect(() => {
        const threadId = thread?.thread.id ?? null;
        if (!threadId) {
            didInitialScrollRef.current = false;
            scrolledThreadIdRef.current = null;
            return;
        }
        if (scrolledThreadIdRef.current === threadId && didInitialScrollRef.current) return;
        if (timeline.length === 0) return;
        const el = scrollRef.current;
        if (!el) return;
        el.scrollTop = el.scrollHeight;
        atBottomRef.current = true;
        didInitialScrollRef.current = true;
        scrolledThreadIdRef.current = threadId;
    }, [thread?.thread.id, timeline.length]);

    useEffect(() => {
        const lengthGrew = timeline.length > prevLengthRef.current;
        prevLengthRef.current = timeline.length;
        if (!lengthGrew) return;
        if (!didInitialScrollRef.current) return;
        if (atBottomRef.current) {
            const el = scrollRef.current;
            if (!el) return;
            el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
        }
    }, [timeline.length]);

    useEffect(() => {
        if (typeof window === "undefined") return;
        const vv = window.visualViewport;
        const update = () => {
            const h = vv ? vv.height : window.innerHeight;
            document.documentElement.style.setProperty("--chat-panel-height", `${h}px`);
        };
        update();
        if (vv) {
            vv.addEventListener("resize", update);
            vv.addEventListener("scroll", update);
        } else {
            window.addEventListener("resize", update);
        }
        return () => {
            if (vv) {
                vv.removeEventListener("resize", update);
                vv.removeEventListener("scroll", update);
            } else {
                window.removeEventListener("resize", update);
            }
            document.documentElement.style.removeProperty("--chat-panel-height");
        };
    }, []);

    useEffect(() => {
        if (scrolledThreadIdRef.current !== (thread?.thread.id ?? null)) {
            didInitialScrollRef.current = false;
        }
    }, [thread?.thread.id]);

    if (!thread) {
        if (loading) {
            return (
                <div className="flex-1 flex flex-col bg-white dark:bg-[#0d1117]">
                    <div className="shrink-0 bg-white dark:bg-[#161b22] px-3 py-2.5 flex items-center gap-2.5">
                        <button
                            onClick={onBack}
                            aria-label="Back"
                            className="md:hidden h-8 w-8 rounded-lg flex items-center justify-center text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-[#21262d] active:scale-90 transition-all shrink-0"
                        >
                            <ChevronLeft size={18} />
                        </button>
                        <div className="h-10 w-10 rounded-full bg-gray-100 dark:bg-[#21262d] animate-pulse" />
                        <div className="flex flex-col flex-1 gap-1.5">
                            <div className="h-3.5 w-24 rounded bg-gray-100 dark:bg-[#21262d] animate-pulse" />
                            <div className="h-2.5 w-20 rounded bg-gray-100 dark:bg-[#21262d] animate-pulse" />
                        </div>
                    </div>
                    <div className="flex-1 px-4 py-6 space-y-3 overflow-hidden">
                        {Array.from({ length: 12 }).map((_, i) => (
                            <div
                                key={i}
                                className={cn(
                                    "flex items-end gap-2",
                                    i % 2 === 0 ? "flex-row" : "flex-row-reverse"
                                )}
                                style={{
                                    animationDelay: `${(i % 8) * 60}ms`,
                                    opacity: Math.max(0.25, 1 - i * 0.07),
                                }}
                            >
                                <div className="h-10 w-10 rounded-full bg-gray-100 dark:bg-[#21262d] animate-pulse shrink-0" />
                                <div
                                    className="h-10 rounded-2xl bg-gray-100 dark:bg-[#21262d] animate-pulse"
                                    style={{ width: `${140 + (i % 3) * 40}px` }}
                                />
                            </div>
                        ))}
                    </div>
                </div>
            );
        }

        return (
            <div className="flex-1 flex flex-col items-center justify-center text-gray-400 space-y-4 bg-white dark:bg-[#0d1117]">
                <div className="p-6 bg-gray-50 dark:bg-[#21262d] rounded-full">
                    <MessageCircle className="w-12 h-12 text-gray-300 dark:text-gray-600" />
                </div>
                <p className="text-xs font-medium text-gray-500">Select a conversation</p>
            </div>
        );
    }

    const other = {
        user_id: thread.other_user_id,
        name: thread.other_user_name,
        avatar_url: thread.other_user_avatar,
    };
    const showImg = !!other.avatar_url && !imgFailed;

    const handleSendText = () => {
        if (!input.trim()) return;
        onSend(thread.thread.id, input, replyingTo?.id || null);
        setInput("");
        setReplyingTo(null);
        atBottomRef.current = true;
    };

    const handleSendInteraction = (args: {
        type: InteractionType;
        templateId: number | null;
        templatePayload: Record<string, unknown>;
        mode: InteractionMode;
        userFields?: Record<string, string>;
        note?: string;
    }) => {
        onSendInteraction({
            threadId: thread.thread.id,
            recipientId: thread.other_user_id,
            ...args,
        });
        atBottomRef.current = true;
    };

    const startEdit = (msg: DMMessage) => {
        setEditingId(msg.id);
        setEditText(msg.content);
        setReplyingTo(null);
    };

    const cancelEdit = () => {
        setEditingId(null);
        setEditText("");
    };

    const saveEdit = () => {
        if (editingId === null || !onEdit) return;
        const trimmed = editText.trim();
        if (!trimmed) return;
        onEdit(thread.thread.id, editingId, trimmed);
        cancelEdit();
    };

    const handleDeleteMessage = (msg: DMMessage) => {
        if (!onDelete) return;
        if (!window.confirm("Delete this message?")) return;
        onDelete(thread.thread.id, msg.id);
    };

    const toggleSelect = (msgId: number) => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(msgId)) next.delete(msgId);
            else next.add(msgId);
            return next;
        });
        safeHaptic(10);
    };

    const exitSelectMode = () => {
        setSelectedIds(new Set());
    };

    const deleteSelected = () => {
        if (!onDelete || selectedIds.size === 0) return;
        const count = selectedIds.size;
        if (!window.confirm(`Delete ${count} message${count === 1 ? "" : "s"}?`)) return;
        safeHaptic([20, 30, 20]);
        const ids = Array.from(selectedIds);
        ids.forEach((id) => onDelete(thread.thread.id, id));
        exitSelectMode();
    };

    const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const startLongPress = (msg: DMMessage) => {
        if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = setTimeout(() => {
            setSelectedIds(new Set([msg.id]));
            safeHaptic(20);
        }, LONG_PRESS_MS);
    };

    const cancelLongPress = () => {
        if (longPressTimerRef.current) {
            clearTimeout(longPressTimerRef.current);
            longPressTimerRef.current = null;
        }
    };

    useEffect(() => () => {
        if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    }, []);

    return (
        <div
            className="flex flex-col min-h-0 w-full overflow-hidden relative bg-white dark:bg-[#0d1117]"
            style={{ height: "var(--chat-panel-height, 100%)" }}
        >
            {/* HEADER */}
            <div className="flex-none bg-white dark:bg-[#161b22] px-3 py-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <button
                        onClick={() => {
                            if (selectMode) exitSelectMode();
                            else onBack();
                        }}
                        aria-label={selectMode ? "Exit select mode" : "Back"}
                        className="md:hidden h-8 w-8 rounded-lg flex items-center justify-center text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-[#21262d] active:scale-90 transition-all shrink-0"
                    >
                        {selectMode ? <X size={16} /> : <ChevronLeft size={18} />}
                    </button>
                    <div className="relative shrink-0">
                        <div className="h-10 w-10 rounded-full overflow-hidden bg-gray-100 dark:bg-[#21262d]">
                            {showImg ? (
                                <img
                                    src={other.avatar_url!}
                                    alt={other.name}
                                    className="h-full w-full object-cover"
                                    draggable={false}
                                    loading="eager"
                                    decoding="async"
                                    referrerPolicy="no-referrer"
                                    onError={() => setImgFailed(true)}
                                />
                            ) : (
                                <div className="h-full w-full flex items-center justify-center bg-gradient-to-br from-emerald-400 to-teal-500 text-white text-[13px] font-bold">
                                    {initials(other.name)}
                                </div>
                            )}
                        </div>
                    </div>
                    <div className="flex flex-col min-w-0 flex-1">
                        <h2 className="text-sm font-semibold text-gray-800 dark:text-gray-200 truncate">
                            {selectMode ? `${selectedIds.size} selected` : other.name}
                        </h2>
                        <span className="text-[10px] text-gray-500 dark:text-gray-400 font-medium">
                            {selectMode ? "Tap messages to select" : "Direct message"}
                        </span>
                    </div>
                </div>
                {!selectMode && (
                    <>
                        <div className="shrink-0">
                            <FollowButton targetUserId={other.user_id} size="sm" />
                        </div>
                        {onClose && (
                            <button
                                onClick={onClose}
                                aria-label="Close"
                                className="hidden md:flex p-2 rounded-xl bg-gray-100 dark:bg-[#21262d] text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-[#30363d] transition-all shrink-0 active:scale-90"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        )}
                    </>
                )}
            </div>

            {/* TIMELINE */}
            <div
                ref={scrollRef}
                onScroll={onScroll}
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar px-4 bg-gray-50 dark:bg-[#0d1117]"
                style={{ touchAction: "pan-y" }}
            >
                {timeline.length === 0 ? (
                    <div className="h-full min-h-[400px] flex flex-col items-center justify-center py-10 text-center">
                        <div className="h-24 w-24 rounded-full overflow-hidden bg-gray-100 dark:bg-[#21262d] mb-4">
                            {showImg ? (
                                <img src={other.avatar_url!} alt={other.name}
                                    className="h-full w-full object-cover" loading="eager"
                                    decoding="async" onError={() => setImgFailed(true)} />
                            ) : (
                                <div className="h-full w-full flex items-center justify-center bg-gradient-to-br from-emerald-400 to-teal-500 text-white text-lg font-bold">
                                    {initials(other.name)}
                                </div>
                            )}
                        </div>
                        <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                            {other.name}
                        </p>
                        <p className="text-[11.5px] text-gray-500 dark:text-gray-400 mt-1 max-w-[240px]">
                            Say hi, or send your first interaction card.
                        </p>
                    </div>
                ) : (
                    <div className="flex flex-col py-6 space-y-3">
                        {timeline.map((item) => {
                            if (item.kind === "interaction") {
                                return (
                                    <InteractionCard
                                        key={`int-${item.data.id}`}
                                        interaction={item.data}
                                        currentUserId={currentUserId}
                                        onRespond={onRespond}
                                        onDismiss={onDismiss}
                                    />
                                );
                            }
                            const msg = item.data;
                            const isMe = msg.sender_id === currentUserId;
                            const isEditing = editingId === msg.id;
                            const isSelected = selectedIds.has(msg.id);
                            const original = msg.reply_to_id
                                ? (timeline.find(
                                    (x) => x.kind === "text" && x.data.id === msg.reply_to_id
                                ) as { kind: "text"; data: DMMessage } | undefined)?.data
                                : null;
                            const wasEdited = !!msg.edited_at && !!msg.original_content
                                && msg.original_content !== msg.content;
                            const age = Date.now() - new Date(msg.created_at).getTime();
                            const canEdit = !!onEdit && age <= EDIT_WINDOW_MS;

                            // ── Tick state ──
                            // Prefer the hook's answer, but fall back to
                            // msg.read_at on the message itself so the blue
                            // double-check works even if getMessageTickState
                            // is missing / not yet wired.
                            const hookTick = getMessageTickState
                                ? getMessageTickState(thread.thread.id, msg.id)
                                : undefined;
                            const msgReadAt = (msg as DMMessage & { read_at?: string | null }).read_at;
                            const tickState: "sent" | "read" =
                                isMe && (hookTick === "read" || !!msgReadAt)
                                    ? "read"
                                    : "sent";

                            return (
                                <MessageItem
                                    key={`txt-${msg.id}`}
                                    msg={msg}
                                    isMe={isMe}
                                    isEditing={isEditing}
                                    isSelected={isSelected}
                                    selectMode={selectMode}
                                    canEdit={canEdit}
                                    canDelete={!!onDelete}
                                    wasEdited={wasEdited}
                                    original={original}
                                    other={other}
                                    showImg={showImg}
                                    editInputRef={editInputRef}
                                    editText={editText}
                                    onEditTextChange={setEditText}
                                    onSaveEdit={saveEdit}
                                    onCancelEdit={cancelEdit}
                                    onStartEdit={startEdit}
                                    onStartReply={setReplyingTo}
                                    onDelete={handleDeleteMessage}
                                    onToggleSelect={toggleSelect}
                                    onLongPressStart={startLongPress}
                                    onLongPressCancel={cancelLongPress}
                                    onInitiateReplySwipe={() => setReplyingTo(msg)}
                                    tickState={tickState}
                                />
                            );
                        })}
                        <div ref={endRef} className="h-2" />
                    </div>
                )}
            </div>

            {/* SELECTION ACTION BAR / COMPOSER */}
            {selectMode ? (
                <div className="flex-none relative bg-white dark:bg-[#161b22] border-t border-gray-100 dark:border-white/5">
                    <div className="p-3 flex items-center gap-2">
                        <button
                            onClick={exitSelectMode}
                            className="h-11 px-4 rounded-xl bg-gray-100 dark:bg-[#21262d] text-gray-700 dark:text-gray-200 text-[12px] font-semibold flex items-center gap-1.5 active:scale-95 transition-all"
                        >
                            Cancel
                        </button>
                        <div className="flex-1 text-center text-[11px] font-medium text-gray-500 dark:text-gray-400">
                            {selectedIds.size} message{selectedIds.size === 1 ? "" : "s"} selected
                        </div>
                        <button
                            onClick={deleteSelected}
                            disabled={!onDelete}
                            className="h-11 px-5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-[12px] font-bold flex items-center gap-1.5 active:scale-95 transition-all disabled:opacity-50"
                        >
                            <Trash2 size={14} />
                            Delete
                        </button>
                    </div>
                </div>
            ) : (
                <div className="flex-none relative bg-white dark:bg-[#161b22]">
                    {replyingTo && (
                        <div className="px-4 py-3 bg-gray-50 dark:bg-[#21262d] flex justify-between items-center">
                            <div className="flex items-center gap-3 overflow-hidden">
                                <div className="h-8 w-0.5 bg-gray-400 dark:bg-gray-600 rounded-full" />
                                <div className="flex flex-col">
                                    <span className="text-[10px] font-medium text-gray-500 dark:text-gray-400">
                                        Replying to {replyingTo.sender_id === currentUserId ? "yourself" : other.name}
                                    </span>
                                    <p className="text-xs text-gray-600 dark:text-gray-300 truncate italic">
                                        "{replyingTo.content}"
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={() => setReplyingTo(null)}
                                className="p-1.5 rounded-full hover:bg-gray-200 dark:hover:bg-[#30363d] transition-colors"
                            >
                                <X className="h-4 w-4 text-gray-500 dark:text-gray-400" />
                            </button>
                        </div>
                    )}
                    <div className="p-3 flex items-center gap-2">
                        <button
                            onClick={() => setLauncherOpen(true)}
                            aria-label="Send interaction"
                            className="h-12 w-12 rounded-2xl bg-gray-100 dark:bg-[#21262d] text-gray-700 dark:text-gray-300 flex items-center justify-center hover:bg-gray-200 dark:hover:bg-[#30363d] active:scale-90 transition-all shrink-0"
                        >
                            <Plus className="h-5 w-5" />
                        </button>
                        <div className="relative flex-1">
                            <Input
                                value={input}
                                placeholder="Type a message…"
                                className="rounded-2xl h-12 bg-gray-50 dark:bg-[#21262d] border-0 px-5 text-sm focus-visible:ring-2 focus-visible:ring-gray-300 dark:focus-visible:ring-[#30363d] transition-all text-gray-800 dark:text-gray-200 placeholder:text-gray-400 dark:placeholder:text-gray-500"
                                onChange={(e) => setInput(e.target.value)}
                                onKeyDown={(e) => e.key === "Enter" && handleSendText()}
                            />
                        </div>
                        <Button
                            onClick={handleSendText}
                            disabled={!input.trim()}
                            className="h-12 w-12 rounded-2xl bg-gray-800 hover:bg-gray-900 dark:bg-[#21262d] dark:hover:bg-[#30363d] text-white transition-all active:scale-90 border-0"
                        >
                            <Send className="h-5 w-5" />
                        </Button>
                    </div>
                </div>
            )}

            <InteractionLauncher
                open={launcherOpen}
                onClose={() => setLauncherOpen(false)}
                templates={templates}
                onSend={handleSendInteraction}
                onSendQuestion={(snap, note) => onSendQuestion(snap, note)}
                onSendChallenge={(snap, note) => onSendChallenge(snap, note)}
                fetchRandomQuestion={fetchRandomQuestion}
                fetchRandomChallenge={fetchRandomChallenge}
            />
        </div>
    );
}