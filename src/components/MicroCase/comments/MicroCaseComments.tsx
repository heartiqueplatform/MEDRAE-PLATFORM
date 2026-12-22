// src/components/MicroCase/comments/MicroCaseComments.tsx
import { useEffect, useRef, useState, useCallback, memo } from "react";
import { Send, MessageCircle, CloudOff, AlertTriangle } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { playSound } from "@/lib/soundManager";
import { haptic } from "@/lib/haptics";
import { CenteredModal } from "@/components/ui/CenteredModal";

import type { CommentNode, CommentVariant } from "./types";
import { resolveEndpoints } from "./types";
import {
    commentsCacheKey, readCommentsCache, writeCommentsCacheNow,
} from "./cache";
import { fetchComments, getProfileCached } from "./api";
import {
    enqueueCommentMutation, pendingCountForUser,
    onQueueChange, onMutationResult, setQueueUser,
} from "./mutationQueue";
import { CommentRow } from "./CommentRow";

const CACHE_WRITE_DEBOUNCE_MS = 400;

const inFlightByKey = new Map<string, Promise<void>>();

function isOffline(): boolean {
    return typeof navigator !== "undefined" && navigator.onLine === false;
}

function safeHaptic(ms: number) {
    try { haptic(ms); } catch { /* ignore */ }
}

/* ── immutable tree update helpers ─────────────────────────── */
function clonePathToNode(
    nodes: CommentNode[],
    predicate: (n: CommentNode) => boolean,
    updater: (n: CommentNode) => CommentNode
): CommentNode[] {
    let changed = false;
    const next = nodes.map((n) => {
        if (predicate(n)) {
            changed = true;
            return updater(n);
        }
        if (n.children.length > 0) {
            const childClone = clonePathToNode(n.children, predicate, updater);
            if (childClone !== n.children) {
                changed = true;
                return { ...n, children: childClone };
            }
        }
        return n;
    });
    return changed ? next : nodes;
}

function removeNodeById(nodes: CommentNode[], id: string): CommentNode[] {
    let changed = false;
    const next = nodes
        .filter((n) => {
            if (n.id === id) { changed = true; return false; }
            return true;
        })
        .map((n) => {
            if (n.children.length === 0) return n;
            const childClone = removeNodeById(n.children, id);
            if (childClone !== n.children) {
                changed = true;
                return { ...n, children: childClone };
            }
            return n;
        });
    return changed ? next : nodes;
}

function findNodeById(nodes: CommentNode[], id: string): CommentNode | null {
    for (const n of nodes) {
        if (n.id === id) return n;
        if (n.children.length > 0) {
            const hit = findNodeById(n.children, id);
            if (hit) return hit;
        }
    }
    return null;
}

export interface MicroCaseCommentsProps {
    cardId: string;
    user: any;
    commentsCount: number;
    onCountChange: (next: number) => void;
    open: boolean;
    onToggleOpen: () => void;
    variant?: CommentVariant;
}

export default memo(function MicroCaseComments({
    cardId,
    user,
    commentsCount,
    onCountChange,
    open,
    onToggleOpen,
    variant = "micro",
}: MicroCaseCommentsProps) {
    const userId = user?.id ?? null;

    const [loading, setLoading] = useState(false);
    const [tree, setTree] = useState<CommentNode[]>([]);
    const [total, setTotal] = useState(commentsCount);
    const [replyTo, setReplyTo] = useState<CommentNode | null>(null);
    const [input, setInput] = useState("");
    const [posting, setPosting] = useState(false);
    const [offlineEmpty, setOfflineEmpty] = useState(false);
    const [pendingSync, setPendingSync] = useState(0);
    const [syncError, setSyncError] = useState<string | null>(null);

    const inputRef = useRef<HTMLTextAreaElement>(null);
    const loadedRef = useRef(false);
    const isMountedRef = useRef(true);
    const key = commentsCacheKey(variant, userId, cardId);

    const persistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const scheduleCacheWrite = useCallback(
        (nextTree: CommentNode[]) => {
            if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
            persistTimerRef.current = setTimeout(() => {
                writeCommentsCacheNow(key, nextTree);
            }, CACHE_WRITE_DEBOUNCE_MS);
        },
        [key]
    );

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
            if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
        };
    }, []);

    useEffect(() => { setTotal(commentsCount); }, [commentsCount]);

    /* ── queue wiring ──────────────────────────────────────── */
    useEffect(() => {
        setQueueUser(userId ?? null);
        return () => setQueueUser(null);
    }, [userId]);

    useEffect(() => {
        if (!userId) { setPendingSync(0); return; }
        void pendingCountForUser(userId).then(setPendingSync);
        const unsubPending = onQueueChange((n) => setPendingSync(n));
        const unsubResult = onMutationResult((m, result) => {
            if (result !== "rejected") return;
            if (m.userId !== userId) return;
            if (m.variant !== variant) return;

            if (m.kind === "like") {
                setTree((prev) => {
                    const target = findNodeById(prev, m.commentId);
                    if (!target) return prev;
                    const expectedLiked = m.op === "add";
                    if (target.has_liked !== expectedLiked) return prev;
                    const next = clonePathToNode(
                        prev,
                        (n) => n.id === m.commentId,
                        (n) => ({
                            ...n,
                            has_liked: !expectedLiked,
                            likes_count: Math.max(0, n.likes_count + (expectedLiked ? -1 : 1)),
                        })
                    );
                    scheduleCacheWrite(next);
                    return next;
                });
                setSyncError("Couldn't save your like — tap again");
            } else if (m.kind === "edit") {
                setSyncError("Couldn't save your edit — tap again");
            } else if (m.kind === "delete") {
                setSyncError("Couldn't delete — tap again");
            }
        });
        return () => { unsubPending(); unsubResult(); };
    }, [userId, variant, scheduleCacheWrite]);

    useEffect(() => {
        if (!syncError) return;
        const t = setTimeout(() => setSyncError(null), 4000);
        return () => clearTimeout(t);
    }, [syncError]);

    /* ── cache-first load when modal opens ─────────────────── */
    useEffect(() => {
        if (!open) return;
        if (loadedRef.current) return;

        const cached = readCommentsCache(key);
        if (cached) {
            setTree(cached.tree);
            setOfflineEmpty(false);
            loadedRef.current = true;
            return;
        }

        if (isOffline()) {
            setOfflineEmpty(true);
            setLoading(false);
            return;
        }

        if (inFlightByKey.has(key)) {
            inFlightByKey.get(key)!.then(() => {
                if (!isMountedRef.current) return;
                const fresh = readCommentsCache(key);
                if (fresh) {
                    setTree(fresh.tree);
                    loadedRef.current = true;
                }
            });
            return;
        }

        const p = (async () => {
            setLoading(true);
            setOfflineEmpty(false);
            try {
                const res = await fetchComments(variant, cardId);
                if (!res) return;
                if (isMountedRef.current) {
                    setTree(res.tree);
                    setTotal(res.total);
                    loadedRef.current = true;
                }
                writeCommentsCacheNow(key, res.tree);
            } catch (err) {
                if (!isOffline()) {
                    console.warn(`[Comments:${variant}] load failed:`, err);
                }
                if (isMountedRef.current && isOffline()) {
                    setOfflineEmpty(true);
                }
            } finally {
                if (isMountedRef.current) setLoading(false);
            }
        })();

        inFlightByKey.set(key, p);
        p.finally(() => inFlightByKey.delete(key));
    }, [open, cardId, variant, key]);

    /* ── post (online-only) ────────────────────────────────── */
    const handlePost = useCallback(async () => {
        const body = input.trim();
        if (!body || !userId || posting) return;
        if (isOffline()) {
            setSyncError("Connect to post a comment");
            return;
        }
        setPosting(true);
        safeHaptic(15);
        try {
            const ep = resolveEndpoints(variant);
            const parent_id = replyTo?.id ?? null;
            const { data: inserted, error } = await supabase
                .from(ep.table)
                .insert({ case_id: cardId, user_id: userId, parent_id, body })
                .select("id, created_at")
                .single();
            if (error) throw error;

            const profile = await getProfileCached(userId);

            const optimistic: CommentNode = {
                id: inserted!.id,
                card_id: cardId,
                user_id: userId,
                parent_id,
                body,
                likes_count: 0,
                created_at: inserted!.created_at ?? new Date().toISOString(),
                author_name: profile?.name ?? "You",
                author_avatar: profile?.avatar_url ?? null,
                children: [],
                has_liked: false,
            };
            setTree((prev) => {
                let nextTree: CommentNode[];
                if (parent_id) {
                    nextTree = clonePathToNode(
                        prev,
                        (n) => n.id === parent_id,
                        (n) => ({ ...n, children: [...n.children, optimistic] })
                    );
                } else {
                    nextTree = [...prev, optimistic];
                }
                scheduleCacheWrite(nextTree);
                return nextTree;
            });
            if (!isMountedRef.current) return;
            setInput("");
            setReplyTo(null);
            setTotal((t) => {
                const next = t + 1;
                onCountChange(next);
                return next;
            });
            try { playSound("tap-correct", false); } catch { /* ignore */ }
        } catch (err) {
            if (!isOffline()) {
                console.warn(`[Comments:${variant}] post failed:`, err);
            }
            setSyncError("Couldn't post — try again");
        } finally {
            if (isMountedRef.current) setPosting(false);
        }
    }, [input, userId, posting, replyTo, cardId, onCountChange, variant, scheduleCacheWrite]);

    /* ── like (queued) ─────────────────────────────────────── */
    const handleLikeComment = useCallback(
        async (comment: CommentNode) => {
            if (!userId) return;
            safeHaptic(10);
            setSyncError(null);
            const wasLiked = comment.has_liked;
            const delta = wasLiked ? -1 : 1;
            const applyToggle = (n: CommentNode): CommentNode => ({
                ...n,
                has_liked: !wasLiked,
                likes_count: Math.max(0, n.likes_count + delta),
            });
            setTree((prev) => {
                const next = clonePathToNode(prev, (n) => n.id === comment.id, applyToggle);
                scheduleCacheWrite(next);
                return next;
            });
            await enqueueCommentMutation({
                userId,
                variant,
                commentId: comment.id,
                kind: "like",
                op: wasLiked ? "remove" : "add",
            });
        },
        [userId, variant, scheduleCacheWrite]
    );

    /* ── delete (queued soft delete) ───────────────────────── */
    const handleDelete = useCallback(
        async (comment: CommentNode) => {
            if (!userId || comment.user_id !== userId) return;
            if (!confirm("Delete this comment?")) return;
            setSyncError(null);
            setTree((prev) => {
                const next = removeNodeById(prev, comment.id);
                scheduleCacheWrite(next);
                return next;
            });
            setTotal((t) => {
                const next = Math.max(0, t - 1);
                onCountChange(next);
                return next;
            });
            await enqueueCommentMutation({
                userId,
                variant,
                commentId: comment.id,
                kind: "delete",
                op: "add",
            });
        },
        [userId, variant, onCountChange, scheduleCacheWrite]
    );

    /* ── edit (queued) ─────────────────────────────────────── */
    const handleSaveEdit = useCallback(
        async (comment: CommentNode, newBody: string) => {
            if (!userId || comment.user_id !== userId) return false;
            const trimmed = newBody.trim();
            if (!trimmed) return false;
            if (trimmed === comment.body) return true;
            setSyncError(null);

            const applyEdit = (n: CommentNode): CommentNode => ({
                ...n,
                body: trimmed,
                updated_at: new Date().toISOString(),
            });
            setTree((prev) => {
                const next = clonePathToNode(prev, (n) => n.id === comment.id, applyEdit);
                scheduleCacheWrite(next);
                return next;
            });
            await enqueueCommentMutation({
                userId,
                variant,
                commentId: comment.id,
                kind: "edit",
                op: "add",
                body: trimmed,
            });
            safeHaptic(12);
            return true;
        },
        [userId, variant, scheduleCacheWrite]
    );

    const startReply = useCallback((comment: CommentNode) => {
        setReplyTo(comment);
        requestAnimationFrame(() => inputRef.current?.focus());
    }, []);

    /* ── composer footer (pinned inside the modal) ─────────── */
    const footer = userId ? (
        <div className="space-y-1.5">
            {syncError && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-400/10 text-rose-700 dark:text-rose-300 text-[11px] font-bold">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span className="flex-1">{syncError}</span>
                </div>
            )}
            {replyTo && (
                <div className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-blue-50 dark:bg-[#0d1c2e]">
                    <p className="text-[11px] text-blue-700 dark:text-blue-300">
                        Replying to <b>{replyTo.author_name}</b>
                    </p>
                    <button
                        onClick={() => setReplyTo(null)}
                        className="text-[11px] text-gray-500 hover:text-gray-700 dark:text-[#8b949e] dark:hover:text-[#e6edf3]"
                    >
                        Cancel
                    </button>
                </div>
            )}
            <div className="flex gap-2 items-end">
                <textarea
                    ref={inputRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            void handlePost();
                        }
                    }}
                    placeholder={
                        isOffline()
                            ? "Connect to post a comment"
                            : replyTo
                                ? `Reply to ${replyTo.author_name}…`
                                : "Write a comment…"
                    }
                    rows={1}
                    disabled={isOffline()}
                    className="flex-1 resize-none bg-gray-100 dark:bg-[#161b22] rounded-xl px-3 py-2 text-[13px] text-gray-900 dark:text-[#e6edf3] placeholder:text-gray-400 dark:placeholder:text-[#8b949e] focus:bg-slate-200 dark:focus:bg-[#21262d] max-h-32 disabled:opacity-60"
                />
                <button
                    onClick={() => void handlePost()}
                    disabled={!input.trim() || posting || isOffline()}
                    className="bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white p-2 rounded-xl flex items-center justify-center min-w-[38px] min-h-[38px] active:scale-95 transition-all"
                    aria-label="Post comment"
                >
                    <Send size={15} />
                </button>
            </div>
        </div>
    ) : undefined;

    const subtitle =
        pendingSync > 0
            ? `${total} comment${total === 1 ? "" : "s"} · Syncing ${pendingSync}`
            : total === 0
                ? "No comments yet"
                : `${total} comment${total === 1 ? "" : "s"}`;

    return (
        <>
            {/* Trigger row on the card — unchanged look, opens the modal */}
            <button
                type="button"
                onClick={onToggleOpen}
                className="w-full flex items-center justify-between px-2 py-2 rounded-xl hover:bg-gray-50 dark:hover:bg-[#161b22] active:scale-[0.99] transition-all"
            >
                <span className="flex items-center gap-2 text-[12px] font-bold text-gray-700 dark:text-[#e6edf3]">
                    <MessageCircle size={15} />
                    {total === 0 ? "Add a comment" : `${total} comment${total === 1 ? "" : "s"}`}
                    {pendingSync > 0 && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-700 dark:text-blue-300">
                            <CloudOff size={11} />
                            {pendingSync}
                        </span>
                    )}
                </span>
                <MessageCircle size={16} className="text-gray-400" />
            </button>

            <CenteredModal
                open={open}
                onClose={onToggleOpen}
                title="Comments"
                subtitle={subtitle}
                maxWidthClass="max-w-lg"
                maxHeight="86vh"
                footer={footer}
            >
                <div className="px-4 pb-3 space-y-1.5">
                    {loading && (
                        <div className="py-6 text-center text-xs text-gray-500 dark:text-[#8b949e]">
                            Loading comments…
                        </div>
                    )}
                    {!loading && offlineEmpty && tree.length === 0 && (
                        <div className="py-6 text-center text-xs text-gray-500 dark:text-[#8b949e]">
                            You&apos;re offline. Reconnect to load comments.
                        </div>
                    )}
                    {!loading && !offlineEmpty && tree.length === 0 && (
                        <div className="py-6 text-center text-xs text-gray-500 dark:text-[#8b949e]">
                            No comments yet — be the first.
                        </div>
                    )}
                    {!loading &&
                        tree.map((c) => (
                            <CommentRow
                                key={c.id}
                                node={c}
                                depth={0}
                                userId={userId}
                                onReply={startReply}
                                onLike={handleLikeComment}
                                onDelete={handleDelete}
                                onSaveEdit={handleSaveEdit}
                            />
                        ))}
                </div>
            </CenteredModal>
        </>
    );
});