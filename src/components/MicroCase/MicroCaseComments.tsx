import { useEffect, useRef, useState, useCallback, useMemo, memo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
    Heart, Send, Trash2, CornerDownRight,
    MessageCircle, ChevronDown, Check, X,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { playSound } from "@/lib/soundManager";
import { haptic } from "@/lib/haptics";
import { UserAvatar } from "@/components/ui/avatar";

type CommentNode = {
    id: string;
    card_id: string;
    user_id: string;
    parent_id: string | null;
    body: string;
    likes_count: number;
    created_at: string;
    updated_at?: string;
    author_name: string;
    author_avatar: string | null;
    children: CommentNode[];
    has_liked: boolean;
};

interface Props {
    cardId: string;
    user: any;
    commentsCount: number;
    onCountChange: (next: number) => void;
    open: boolean;
    onToggleOpen: () => void;
    variant?: "micro" | "ward";
}

// ── cache config ───────────────────────────────────────────
const COMMENTS_CACHE_PREFIX = "micro_comments_v1_";
const COMMENTS_TTL_MS = 2 * 60 * 1000;
const PROFILE_CACHE_PREFIX = "comment_profile_v1_";
const PROFILE_TTL_MS = 30 * 60 * 1000;
const CACHE_WRITE_DEBOUNCE_MS = 400;

function cacheKey(variant: "micro" | "ward", userId: string | null, cardId: string) {
    return `${COMMENTS_CACHE_PREFIX}${variant}_${userId ?? "anon"}_${cardId}`;
}

interface CommentsCacheEnvelope {
    tree: CommentNode[];
    ts: number;
}

// Module-level in-flight dedupe, keyed by cache key.
const inFlightByKey = new Map<string, Promise<void>>();

// Module-level profile cache.
const profileCache = new Map<string, { name: string; avatar_url: string | null; ts: number }>();

async function getProfileCached(userId: string): Promise<{ name: string; avatar_url: string | null } | null> {
    const cached = profileCache.get(userId);
    if (cached && Date.now() - cached.ts < PROFILE_TTL_MS) {
        return { name: cached.name, avatar_url: cached.avatar_url };
    }
    try {
        const { data } = await supabase
            .from("profiles")
            .select("name, avatar_url")
            .eq("user_id", userId)
            .maybeSingle();
        if (data) {
            const entry = {
                name: data.name ?? "You",
                avatar_url: data.avatar_url ?? null,
                ts: Date.now(),
            };
            profileCache.set(userId, entry);
            return { name: entry.name, avatar_url: entry.avatar_url };
        }
    } catch { /* ignore */ }
    return null;
}

function readCommentsCache(key: string): CommentsCacheEnvelope | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as CommentsCacheEnvelope;
        if (!parsed || !Array.isArray(parsed.tree)) return null;
        if (Date.now() - (parsed.ts ?? 0) > COMMENTS_TTL_MS) return null;
        return parsed;
    } catch {
        return null;
    }
}

function writeCommentsCacheNow(key: string, tree: CommentNode[]) {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(key, JSON.stringify({ tree, ts: Date.now() }));
    } catch { /* quota */ }
}

function isOffline(): boolean {
    return typeof navigator !== "undefined" && navigator.onLine === false;
}

function safeHaptic(ms: number) {
    try { haptic(ms); } catch { /* ignore */ }
}

// ── Endpoint resolver ──
function resolveEndpoints(variant: "micro" | "ward") {
    if (variant === "ward") {
        return {
            rpcList: "get_ward_case_comments",
            rpcLikes: "get_ward_comment_states",
            table: "user_ward_case_comments",
            likesTable: "user_ward_case_comment_likes",
        };
    }
    return {
        rpcList: "get_micro_case_comments",
        rpcLikes: "get_micro_comment_likes",
        table: "micro_case_comments",
        likesTable: "micro_case_comment_likes",
    };
}

function buildTree(flat: any[], likedSet: Set<string>): CommentNode[] {
    const byId = new Map<string, CommentNode>();
    const roots: CommentNode[] = [];
    for (const c of flat) {
        byId.set(c.id, {
            ...c,
            likes_count: Number(c.likes_count ?? 0),
            children: [],
            has_liked: likedSet.has(c.id),
        });
    }
    for (const c of byId.values()) {
        if (c.parent_id && byId.has(c.parent_id)) {
            byId.get(c.parent_id)!.children.push(c);
        } else {
            roots.push(c);
        }
    }
    return roots;
}

// ── Immutable tree-update helpers (clone only along the path) ──
// Replaces the previous JSON.parse(JSON.stringify(prev)) approach, which
// cloned every node on every like/edit. These clone only the ancestors of
// the target node, leaving all sibling subtrees intact by reference.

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

export default memo(function MicroCaseComments({
    cardId,
    user,
    commentsCount,
    onCountChange,
    open,
    onToggleOpen,
    variant = "micro",
}: Props) {
    const ep = resolveEndpoints(variant);
    const userId = user?.id ?? null;

    const [loading, setLoading] = useState(false);
    const [tree, setTree] = useState<CommentNode[]>([]);
    const [total, setTotal] = useState(commentsCount);
    const [replyTo, setReplyTo] = useState<CommentNode | null>(null);
    const [input, setInput] = useState("");
    const [posting, setPosting] = useState(false);
    const [offlineEmpty, setOfflineEmpty] = useState(false);

    const inputRef = useRef<HTMLTextAreaElement>(null);
    const loadedRef = useRef(false);
    const isMountedRef = useRef(true);
    const key = cacheKey(variant, userId, cardId);

    // Debounced cache writes.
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

    // ── Cache-first load when comments open ──
    useEffect(() => {
        if (!open) return;
        if (loadedRef.current) return;

        // 1) Try cache first.
        const cached = readCommentsCache(key);
        if (cached) {
            setTree(cached.tree);
            setOfflineEmpty(false);
            loadedRef.current = true; // cache counts as loaded
            return;
        }

        // 2) Offline + no cache → friendly message, no RPC.
        if (isOffline()) {
            setOfflineEmpty(true);
            setLoading(false);
            return;
        }

        // 3) Dedupe concurrent fetches across hook instances.
        if (inFlightByKey.has(key)) {
            // Another instance is already fetching this key — wait for it,
            // then read the cache it wrote.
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
                const idParam = variant === "ward" ? { p_case_id: cardId } : { p_card_id: cardId };
                const [{ data: rows }, { data: likes }] = await Promise.all([
                    supabase.rpc(ep.rpcList, idParam),
                    supabase.rpc(ep.rpcLikes, idParam),
                ]);
                const likedSet = new Set<string>();
                (likes ?? []).forEach((l: any) => {
                    if (l.comment_id) likedSet.add(l.comment_id);
                    else if (l.id) likedSet.add(l.id);
                });
                const flat = rows ?? [];
                const built = buildTree(flat, likedSet);
                if (isMountedRef.current) {
                    setTree(built);
                    setTotal(flat.length);
                    loadedRef.current = true; // only on success
                }
                writeCommentsCacheNow(key, built);
            } catch (err) {
                if (!isOffline()) {
                    console.warn(`[Comments:${variant}] load failed:`, err);
                }
                if (isMountedRef.current && isOffline()) {
                    setOfflineEmpty(true);
                }
                // Note: loadedRef stays false → next open retries.
            } finally {
                if (isMountedRef.current) setLoading(false);
            }
        })();

        inFlightByKey.set(key, p);
        p.finally(() => inFlightByKey.delete(key));
    }, [open, cardId, variant, ep.rpcList, ep.rpcLikes, key]);

    const handlePost = useCallback(async () => {
        const body = input.trim();
        if (!body || !userId || posting) return;
        setPosting(true);
        safeHaptic(15);
        try {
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
        } finally {
            if (isMountedRef.current) setPosting(false);
        }
    }, [input, userId, posting, replyTo, cardId, onCountChange, variant, ep.table, scheduleCacheWrite]);

    const handleLikeComment = useCallback(
        async (comment: CommentNode) => {
            if (!userId) return;
            safeHaptic(10);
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

            if (isOffline()) return;

            try {
                if (wasLiked) {
                    await supabase
                        .from(ep.likesTable)
                        .delete()
                        .match({ comment_id: comment.id, user_id: userId });
                } else {
                    await supabase
                        .from(ep.likesTable)
                        .insert({ comment_id: comment.id, user_id: userId });
                }
            } catch (err) {
                if (!isOffline()) {
                    console.warn(`[Comments:${variant}] like failed:`, err);
                }
                setTree((prev) => {
                    const next = clonePathToNode(
                        prev,
                        (n) => n.id === comment.id,
                        (n) => ({
                            ...n,
                            has_liked: wasLiked,
                            likes_count: Math.max(0, n.likes_count - delta),
                        })
                    );
                    scheduleCacheWrite(next);
                    return next;
                });
            }
        },
        [userId, variant, ep.likesTable, scheduleCacheWrite]
    );

    const handleDelete = useCallback(
        async (comment: CommentNode) => {
            if (!userId || comment.user_id !== userId) return;
            if (!confirm("Delete this comment?")) return;
            if (isOffline()) return;
            try {
                await supabase
                    .from(ep.table)
                    .update({ is_deleted: true })
                    .eq("id", comment.id);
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
            } catch (err) {
                if (!isOffline()) {
                    console.warn(`[Comments:${variant}] delete failed:`, err);
                }
            }
        },
        [userId, onCountChange, variant, ep.table, scheduleCacheWrite]
    );

    const handleSaveEdit = useCallback(
        async (comment: CommentNode, newBody: string) => {
            if (!userId || comment.user_id !== userId) return false;
            const trimmed = newBody.trim();
            if (!trimmed) return false;
            if (trimmed === comment.body) return true;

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

            if (isOffline()) return true;

            try {
                const { error } = await supabase
                    .from(ep.table)
                    .update({ body: trimmed })
                    .eq("id", comment.id)
                    .eq("user_id", userId);
                if (error) throw error;
                safeHaptic(12);
                return true;
            } catch (err) {
                if (!isOffline()) {
                    console.warn(`[Comments:${variant}] edit failed:`, err);
                }
                setTree((prev) => {
                    const next = clonePathToNode(
                        prev,
                        (n) => n.id === comment.id,
                        (n) => ({ ...n, body: comment.body, updated_at: comment.updated_at })
                    );
                    scheduleCacheWrite(next);
                    return next;
                });
                return false;
            }
        },
        [userId, variant, ep.table, scheduleCacheWrite]
    );

    const startReply = useCallback((comment: CommentNode) => {
        setReplyTo(comment);
        requestAnimationFrame(() => inputRef.current?.focus());
    }, []);

    return (
        <div className="mt-1">
            <button
                type="button"
                onClick={onToggleOpen}
                className="w-full flex items-center justify-between px-2 py-2 rounded-xl hover:bg-gray-50 dark:hover:bg-[#161b22] active:scale-[0.99] transition-all"
            >
                <span className="flex items-center gap-2 text-[12px] font-bold text-gray-700 dark:text-[#e6edf3]">
                    <MessageCircle size={15} />
                    {total === 0 ? "Add a comment" : `${total} comment${total === 1 ? "" : "s"}`}
                </span>
                <ChevronDown size={16} className={`text-gray-400 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>

            <AnimatePresence initial={false}>
                {open && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.18 }}
                        className="overflow-hidden"
                    >
                        <div className="pt-2 space-y-1.5">
                            {loading && (
                                <div className="py-4 text-center text-xs text-gray-500 dark:text-[#8b949e]">
                                    Loading comments…
                                </div>
                            )}
                            {!loading && offlineEmpty && tree.length === 0 && (
                                <div className="py-4 text-center text-xs text-gray-500 dark:text-[#8b949e]">
                                    You&apos;re offline. Reconnect to load comments.
                                </div>
                            )}
                            {!loading && !offlineEmpty && tree.length === 0 && (
                                <div className="py-4 text-center text-xs text-gray-500 dark:text-[#8b949e]">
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

                            {userId && (
                                <div className="flex gap-2 items-end pt-1">
                                    <textarea
                                        ref={inputRef}
                                        value={input}
                                        onChange={(e) => setInput(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter" && !e.shiftKey) {
                                                e.preventDefault();
                                                handlePost();
                                            }
                                        }}
                                        placeholder={replyTo ? `Reply to ${replyTo.author_name}…` : "Write a comment…"}
                                        rows={1}
                                        className="flex-1 resize-none bg-gray-100 dark:bg-[#161b22] border-0 rounded-xl px-3 py-2 text-[13px] text-gray-900 dark:text-[#e6edf3] placeholder:text-gray-400 dark:placeholder:text-[#8b949e] outline-none focus:ring-2 focus:ring-blue-500 max-h-32"
                                    />
                                    <button
                                        onClick={handlePost}
                                        disabled={!input.trim() || posting}
                                        className="bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white p-2 rounded-xl flex items-center justify-center min-w-[38px] min-h-[38px] active:scale-95 transition-all"
                                        aria-label="Post comment"
                                    >
                                        <Send size={15} />
                                    </button>
                                </div>
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
});

// ── One row (recursive, with inline edit) ───────────────────
interface CommentRowProps {
    node: CommentNode;
    depth: number;
    userId: string | null;
    onReply: (c: CommentNode) => void;
    onLike: (c: CommentNode) => void;
    onDelete: (c: CommentNode) => void;
    onSaveEdit: (c: CommentNode, newBody: string) => Promise<boolean>;
}

const CommentRow = memo(function CommentRow({
    node, depth, userId, onReply, onLike, onDelete, onSaveEdit,
}: CommentRowProps) {
    const isMine = userId && node.user_id === userId;
    const maxDepth = 4;
    const indent = Math.min(depth, maxDepth) * 14;
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(node.body);
    const [saving, setSaving] = useState(false);
    const editRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        if (editing && editRef.current) {
            editRef.current.focus();
            const len = editRef.current.value.length;
            editRef.current.setSelectionRange(len, len);
        }
    }, [editing]);

    useEffect(() => {
        if (!editing) setDraft(node.body);
    }, [node.body, editing]);

    const isEdited =
        node.updated_at &&
        new Date(node.updated_at).getTime() - new Date(node.created_at).getTime() > 2000;

    return (
        <div>
            <div className="flex gap-2 items-start" style={{ marginLeft: indent }}>
                <UserAvatar
                    src={node.author_avatar}
                    name={node.author_name}
                    size="xs"
                    className="!w-7 !h-7 shrink-0"
                />
                <div className="flex-1 min-w-0">
                    {editing ? (
                        <div className="bg-gray-100 dark:bg-[#161b22] rounded-xl px-2.5 py-1.5">
                            <div className="flex items-center gap-1.5 mb-1">
                                <p className="text-[11px] font-bold text-gray-900 dark:text-[#e6edf3] truncate">
                                    {node.author_name}
                                </p>
                                <span className="text-[9px] text-blue-600 dark:text-blue-400 font-bold">
                                    editing
                                </span>
                            </div>
                            <textarea
                                ref={editRef}
                                value={draft}
                                onChange={(e) => setDraft(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Escape") { e.preventDefault(); setEditing(false); setDraft(node.body); }
                                    else if (e.key === "Enter" && !e.shiftKey) {
                                        e.preventDefault();
                                        (async () => {
                                            if (saving) return;
                                            setSaving(true);
                                            const ok = await onSaveEdit(node, draft);
                                            setSaving(false);
                                            if (ok) setEditing(false);
                                        })();
                                    }
                                }}
                                rows={2}
                                className="w-full resize-none bg-transparent border-0 outline-none text-[13px] text-gray-900 dark:text-[#e6edf3] leading-snug max-h-40"
                                style={{ minHeight: 40 }}
                            />
                            <div className="flex items-center justify-end gap-1.5 mt-1 pt-1 border-t border-gray-200/60 dark:border-[#30363d]">
                                <button
                                    onClick={() => { setEditing(false); setDraft(node.body); }}
                                    disabled={saving}
                                    className="flex items-center gap-1 text-[11px] font-bold text-gray-500 hover:text-gray-700 dark:text-[#8b949e] dark:hover:text-[#e6edf3] px-2 py-1 rounded-md hover:bg-gray-200 dark:hover:bg-[#21262d] active:scale-95 transition-all disabled:opacity-50"
                                >
                                    <X size={11} />
                                    Cancel
                                </button>
                                <button
                                    onClick={async () => {
                                        if (saving) return;
                                        setSaving(true);
                                        const ok = await onSaveEdit(node, draft);
                                        setSaving(false);
                                        if (ok) setEditing(false);
                                    }}
                                    disabled={saving || !draft.trim() || draft.trim() === node.body}
                                    className="flex items-center gap-1 text-[11px] font-bold text-white bg-blue-600 hover:bg-blue-700 px-2 py-1 rounded-md active:scale-95 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    <Check size={11} />
                                    {saving ? "Saving…" : "Save"}
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="bg-gray-100 dark:bg-[#161b22] rounded-xl px-2.5 py-1.5">
                            <div className="flex items-center gap-1.5 mb-0.5">
                                <p className="text-[11px] font-bold text-gray-900 dark:text-[#e6edf3] truncate">
                                    {node.author_name}
                                </p>
                                <span className="text-[9px] text-gray-500 dark:text-[#8b949e] flex-shrink-0">
                                    {new Date(node.created_at).toLocaleDateString(undefined, {
                                        month: "short",
                                        day: "numeric",
                                    })}
                                </span>
                                {isEdited && (
                                    <span className="text-[9px] text-gray-400 dark:text-[#8b949e] italic flex-shrink-0">
                                        · edited
                                    </span>
                                )}
                            </div>
                            <p className="text-[13px] text-gray-800 dark:text-[#e6edf3] break-words whitespace-pre-wrap">
                                {node.body}
                            </p>
                        </div>
                    )}

                    {!editing && (
                        <div className="flex items-center gap-3 mt-1 ml-1">
                            <button
                                onClick={() => onLike(node)}
                                className={`flex items-center gap-1 text-[10px] font-bold transition-colors ${node.has_liked
                                    ? "text-rose-500"
                                    : "text-gray-500 hover:text-rose-500 dark:text-[#8b949e] dark:hover:text-rose-400"
                                    }`}
                            >
                                <Heart size={11} fill={node.has_liked ? "currentColor" : "none"} />
                                {node.likes_count > 0 && node.likes_count}
                            </button>
                            <button
                                onClick={() => onReply(node)}
                                className="flex items-center gap-1 text-[10px] font-bold text-gray-500 hover:text-blue-600 dark:text-[#8b949e] dark:hover:text-blue-400 transition-colors"
                            >
                                <CornerDownRight size={11} />
                                Reply
                            </button>
                            {isMine && (
                                <>
                                    <button
                                        onClick={() => { setDraft(node.body); setEditing(true); }}
                                        className="flex items-center gap-1 text-[10px] font-bold text-gray-500 hover:text-blue-600 dark:text-[#8b949e] dark:hover:text-blue-400 transition-colors"
                                    >
                                        ✏️ Edit
                                    </button>
                                    <button
                                        onClick={() => onDelete(node)}
                                        className="flex items-center gap-1 text-[10px] font-bold text-gray-500 hover:text-red-600 dark:text-[#8b949e] dark:hover:text-red-400 transition-colors"
                                    >
                                        <Trash2 size={11} />
                                        Delete
                                    </button>
                                </>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {node.children.length > 0 && (
                <div className="mt-1.5 space-y-1.5">
                    {node.children.map((child) => (
                        <CommentRow
                            key={child.id}
                            node={child}
                            depth={depth + 1}
                            userId={userId}
                            onReply={onReply}
                            onLike={onLike}
                            onDelete={onDelete}
                            onSaveEdit={onSaveEdit}
                        />
                    ))}
                </div>
            )}
        </div>
    );
});