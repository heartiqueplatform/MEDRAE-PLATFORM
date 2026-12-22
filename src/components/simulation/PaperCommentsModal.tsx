// src/components/simulation/PaperCommentsModal.tsx
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MessageCircle, Pencil, Send, Trash2, X } from "lucide-react";
import { CenteredModal } from "@/components/ui/CenteredModal";
import {
    fetchPaperComments,
    postPaperComment,
    softDeletePaperComment,
} from "./hooks/paperReactions";
import { supabase } from "@/lib/supabaseClient";

/* ── comments cache ─────────────────────────────────────────────── */
const COMMENTS_CACHE_PREFIX = "paper_comments_v1_";
const COMMENTS_TTL_MS = 2 * 60 * 1000;      // 2 min fresh window
const COMMENTS_HARD_STALE_MS = 24 * 60 * 60 * 1000; // 24 h hard stale

type CommentsCacheEnvelope = {
    data: any[];
    fetchedAt: number;
};

function readCommentsCache(paperId: string): CommentsCacheEnvelope | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(COMMENTS_CACHE_PREFIX + paperId);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object") return null;
        if (!Array.isArray(parsed.data)) return null;
        if (typeof parsed.fetchedAt !== "number") return null;
        if (Date.now() - parsed.fetchedAt > COMMENTS_HARD_STALE_MS) return null;
        return parsed as CommentsCacheEnvelope;
    } catch {
        return null;
    }
}

function writeCommentsCache(paperId: string, data: any[]): void {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(
            COMMENTS_CACHE_PREFIX + paperId,
            JSON.stringify({ data, fetchedAt: Date.now() } satisfies CommentsCacheEnvelope)
        );
    } catch { /* quota */ }
}

function commentsAreFresh(env: CommentsCacheEnvelope | null): boolean {
    if (!env) return false;
    return Date.now() - env.fetchedAt < COMMENTS_TTL_MS;
}

function isOffline(): boolean {
    return typeof navigator !== "undefined" && navigator.onLine === false;
}

export function PaperCommentsModal({
    paperId,
    paperTitle,
    currentUserId,
    onClose,
}: {
    paperId: string;
    paperTitle: string;
    currentUserId: string | null;
    onClose: () => void;
}) {
    // Seed from cache synchronously — no skeleton on reopen if cache exists.
    const [comments, setComments] = useState<any[]>(() => {
        const c = readCommentsCache(paperId);
        return c?.data ?? [];
    });
    const [loading, setLoading] = useState<boolean>(() => !readCommentsCache(paperId));
    const [text, setText] = useState("");
    const [replyTo, setReplyTo] = useState<number | null>(null);
    const [posting, setPosting] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [editText, setEditText] = useState("");
    const scrollRef = useRef<HTMLDivElement>(null);
    const inFlightRef = useRef(false);

    const load = useCallback(async () => {
        // Cache first — paint immediately.
        const cached = readCommentsCache(paperId);
        if (cached) {
            setComments(cached.data);
            setLoading(false);
            if (commentsAreFresh(cached)) return;   // fresh → skip network
        } else {
            setLoading(true);
        }

        // Offline with cache → keep cache. Offline without cache → show empty.
        if (isOffline()) {
            setLoading(false);
            return;
        }

        if (inFlightRef.current) return;
        inFlightRef.current = true;
        try {
            const rows = await fetchPaperComments(paperId);
            setComments(rows);
            writeCommentsCache(paperId, rows);
        } finally {
            inFlightRef.current = false;
            setLoading(false);
        }
    }, [paperId]);

    useEffect(() => {
        void load();
    }, [load]);

    const roots = useMemo(
        () => comments.filter((c) => !c.parent_id),
        [comments]
    );
    const childrenOf = useCallback(
        (id: number) => comments.filter((c) => c.parent_id === id),
        [comments]
    );

    const persist = useCallback((next: any[]) => {
        setComments(next);
        writeCommentsCache(paperId, next);
    }, [paperId]);

    const submit = async () => {
        if (!currentUserId || !text.trim() || posting) return;
        setPosting(true);
        try {
            const inserted = await postPaperComment(
                paperId,
                currentUserId,
                text.trim(),
                replyTo
            );
            if (inserted) {
                const next = [...comments, inserted];
                persist(next);
                setText("");
                setReplyTo(null);
                scrollRef.current?.scrollTo({
                    top: scrollRef.current.scrollHeight,
                    behavior: "smooth",
                });
            }
        } finally {
            setPosting(false);
        }
    };

    const remove = async (commentId: number) => {
        if (!currentUserId) return;
        const ok = await softDeletePaperComment(commentId, currentUserId);
        if (ok) {
            const next = comments.map((c) =>
                c.id === commentId
                    ? { ...c, deleted: true, content: "This comment was deleted" }
                    : c
            );
            persist(next);
        }
    };

    const beginEdit = (comment: any) => {
        setEditingId(comment.id);
        setEditText(comment.content || "");
    };

    const cancelEdit = () => {
        setEditingId(null);
        setEditText("");
    };

    const saveEdit = async (commentId: number) => {
        if (!currentUserId) return;
        const value = editText.trim();
        if (!value) return;
        // optimistic
        const prev = comments;
        const next = comments.map((c) =>
            c.id === commentId ? { ...c, content: value } : c
        );
        persist(next);
        setEditingId(null);
        setEditText("");
        try {
            const { error } = await supabase
                .from("paper_comments")
                .update({ content: value })
                .eq("id", commentId)
                .eq("user_id", currentUserId);
            if (error) throw error;
        } catch {
            // rollback to previous
            persist(prev);
        }
    };

    const replyAuthor = replyTo
        ? comments.find((c) => c.id === replyTo)?.profiles?.name || "this comment"
        : null;

    return (
        <CenteredModal
            open
            onClose={onClose}
            maxWidthClass="max-w-lg"
            maxHeight="90vh"
            hideHeader
            footer={
                <div className="px-4 py-3">
                    {replyAuthor && (
                        <div className="flex items-center justify-between mb-2 text-[11px]">
                            <span className="text-slate-500">
                                Replying to <b>{replyAuthor}</b>
                            </span>
                            <button
                                onClick={() => setReplyTo(null)}
                                className="text-slate-400 hover:text-slate-600"
                            >
                                Cancel
                            </button>
                        </div>
                    )}
                    <div className="flex items-end gap-2">
                        <textarea
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                            placeholder="Write a comment…"
                            rows={2}
                            className="flex-1 resize-none rounded-xl bg-slate-100 dark:bg-white/[0.06] px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                        />
                        <button
                            onClick={() => void submit()}
                            disabled={!text.trim() || posting || !currentUserId}
                            className="shrink-0 h-10 px-3 rounded-xl bg-blue-600 text-white font-bold text-xs flex items-center gap-1.5 disabled:opacity-50"
                        >
                            <Send className="w-3.5 h-3.5" />
                            {posting ? "…" : "Send"}
                        </button>
                    </div>
                </div>
            }
        >
            {/* Header */}
            <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-white/10">
                <div className="min-w-0">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        Comments
                    </h2>
                    <p className="text-[11px] text-slate-500 truncate">{paperTitle}</p>
                </div>
                <button
                    onClick={onClose}
                    className="h-8 w-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5"
                    aria-label="Close"
                >
                    <X className="w-4 h-4" />
                </button>
            </div>

            {/* Scrollable comment list */}
            <div
                ref={scrollRef}
                className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3"
            >
                {loading ? (
                    <div className="space-y-3">
                        {[1, 2, 3].map((i) => (
                            <div key={i} className="h-14 rounded-xl bg-slate-100 animate-pulse" />
                        ))}
                    </div>
                ) : roots.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-10 text-center">
                        <MessageCircle className="w-8 h-8 text-slate-300 mb-2" />
                        <p className="text-sm font-semibold text-slate-500">No comments yet</p>
                        <p className="text-xs text-slate-400 mt-1">
                            Be the first to share your thoughts
                        </p>
                    </div>
                ) : (
                    roots.map((c) => (
                        <div key={c.id} className="space-y-2">
                            <CommentRow
                                comment={c}
                                currentUserId={currentUserId}
                                editingId={editingId}
                                editText={editText}
                                setEditText={setEditText}
                                onBeginEdit={() => beginEdit(c)}
                                onCancelEdit={cancelEdit}
                                onSaveEdit={(id) => void saveEdit(id)}
                                onReply={() => setReplyTo(c.id)}
                                onDelete={() => void remove(c.id)}
                            />
                            {childrenOf(c.id).length > 0 && (
                                <div className="ml-8 space-y-2">
                                    {childrenOf(c.id).map((r) => (
                                        <CommentRow
                                            key={r.id}
                                            comment={r}
                                            currentUserId={currentUserId}
                                            editingId={editingId}
                                            editText={editText}
                                            setEditText={setEditText}
                                            onBeginEdit={() => beginEdit(r)}
                                            onCancelEdit={cancelEdit}
                                            onSaveEdit={(id) => void saveEdit(id)}
                                            onReply={() => setReplyTo(c.id)}
                                            onDelete={() => void remove(r.id)}
                                            isReply
                                        />
                                    ))}
                                </div>
                            )}
                        </div>
                    ))
                )}
            </div>
        </CenteredModal>
    );
}

function CommentRow({
    comment,
    currentUserId,
    editingId,
    editText,
    setEditText,
    onBeginEdit,
    onCancelEdit,
    onSaveEdit,
    onReply,
    onDelete,
    isReply = false,
}: {
    comment: any;
    currentUserId: string | null;
    editingId: number | null;
    editText: string;
    setEditText: (v: string) => void;
    onBeginEdit: () => void;
    onCancelEdit: () => void;
    onSaveEdit: (id: number) => void;
    onReply: () => void;
    onDelete: () => void;
    isReply?: boolean;
}) {
    const isMine = currentUserId && comment.user_id === currentUserId;
    const isEditing = editingId === comment.id;
    const name = comment.profiles?.name || "User";
    const avatar = comment.profiles?.avatar_url;
    const initials = name
        .split(" ")
        .map((s: string) => s[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();

    return (
        <div className="flex gap-2">
            <div className="h-8 w-8 rounded-full overflow-hidden bg-slate-200 shrink-0 flex items-center justify-center text-[11px] font-bold text-slate-600">
                {avatar ? (
                    <img src={avatar} alt={name} className="w-full h-full object-cover" />
                ) : (
                    initials
                )}
            </div>
            <div className="flex-1 min-w-0">
                <div className="rounded-2xl bg-slate-100 dark:bg-white/[0.06] px-3 py-2">
                    <p className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                        {name}
                    </p>
                    {isEditing ? (
                        <div className="mt-1 space-y-1.5">
                            <textarea
                                value={editText}
                                onChange={(e) => setEditText(e.target.value)}
                                rows={2}
                                className="w-full resize-none rounded-lg bg-white dark:bg-[#0d1117] px-2 py-1.5 text-[13px] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                            />
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => onSaveEdit(comment.id)}
                                    disabled={!editText.trim()}
                                    className="text-[10px] font-bold text-blue-600 disabled:opacity-40"
                                >
                                    Save
                                </button>
                                <button
                                    onClick={onCancelEdit}
                                    className="text-[10px] font-bold text-slate-400"
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    ) : (
                        <p
                            className={`text-[13px] leading-snug mt-0.5 ${comment.deleted
                                ? "italic text-slate-400"
                                : "text-slate-700 dark:text-slate-200"
                                }`}
                        >
                            {comment.content}
                        </p>
                    )}
                </div>
                <div className="flex items-center gap-3 mt-1 ml-3">
                    {!comment.deleted && !isReply && !isEditing && (
                        <button
                            onClick={onReply}
                            className="text-[10px] font-bold text-slate-400 hover:text-blue-600"
                        >
                            Reply
                        </button>
                    )}
                    {isMine && !comment.deleted && !isEditing && (
                        <>
                            <button
                                onClick={onBeginEdit}
                                className="text-[10px] font-bold text-slate-400 hover:text-blue-600 flex items-center gap-0.5"
                            >
                                <Pencil className="w-3 h-3" />
                                Edit
                            </button>
                            <button
                                onClick={onDelete}
                                className="text-[10px] font-bold text-slate-400 hover:text-rose-600 flex items-center gap-0.5"
                            >
                                <Trash2 className="w-3 h-3" />
                                Delete
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}