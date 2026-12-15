// src/components/dailystatus/CommentsDrawer.tsx
import { useCallback, useEffect, useRef, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { Loader2, MessageCircle, Send, Trash2, X } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { CenteredModal } from "@/components/ui/CenteredModal";

interface CommentsDrawerProps {
    post: { id: number };
    onClose: () => void;
    currentUser: { id: string } | null | undefined;
    currentProfile: { username?: string; name?: string; avatar_url?: string } | null;
    onCountChange?: (postId: number, delta: number) => void;
}

export function CommentsDrawer({
    post,
    onClose,
    currentUser,
    currentProfile,
    onCountChange,
}: CommentsDrawerProps) {
    const [comments, setComments] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [draft, setDraft] = useState("");
    const [sending, setSending] = useState(false);
    const listRef = useRef<HTMLDivElement>(null);
    const channelRef = useRef<any>(null);

    const loadComments = useCallback(async () => {
        setLoading(true);
        try {
            const { data, error } = await supabase
                .from("daily_post_comments")
                .select("id, content, created_at, user_id")
                .eq("post_id", post.id)
                .order("created_at", { ascending: true });

            if (error) throw error;

            const userIds = [...new Set((data || []).map((c) => c.user_id).filter(Boolean))];
            let profileMap = new Map<string, any>();
            if (userIds.length > 0) {
                const { data: profiles } = await supabase
                    .from("profiles")
                    .select("user_id, username, name, avatar_url")
                    .in("user_id", userIds);
                profileMap = new Map((profiles || []).map((p) => [p.user_id, p]));
            }

            setComments(
                (data || []).map((c) => ({
                    ...c,
                    profile: profileMap.get(c.user_id) || {
                        username: "Unknown",
                        name: "Unknown",
                        avatar_url: null,
                    },
                }))
            );
        } catch (err) {
            console.error("Load comments failed:", err);
            toast.error("Couldn't load comments");
        } finally {
            setLoading(false);
        }
    }, [post.id]);

    useEffect(() => {
        loadComments();
    }, [loadComments]);

    useEffect(() => {
        if (!post.id) return;
        const ch = supabase
            .channel(`comments:${post.id}`)
            .on(
                "postgres_changes",
                {
                    event: "*",
                    schema: "public",
                    table: "daily_post_comments",
                    filter: `post_id=eq.${post.id}`,
                },
                () => {
                    loadComments();
                }
            )
            .subscribe();
        channelRef.current = ch;
        return () => {
            supabase.removeChannel(ch);
        };
    }, [post.id, loadComments]);

    useEffect(() => {
        if (listRef.current) {
            listRef.current.scrollTop = listRef.current.scrollHeight;
        }
    }, [comments.length]);

    const handleSend = async () => {
        const text = draft.trim();
        if (!text || !currentUser?.id || sending) return;

        setSending(true);
        const optimistic = {
            id: `temp-${Date.now()}`,
            content: text,
            created_at: new Date().toISOString(),
            user_id: currentUser.id,
            profile: {
                username: currentProfile?.username || "You",
                name: currentProfile?.name || "You",
                avatar_url: currentProfile?.avatar_url || null,
            },
            __pending: true,
        };
        setComments((prev) => [...prev, optimistic]);
        setDraft("");

        try {
            const { data, error } = await supabase
                .from("daily_post_comments")
                .insert({
                    post_id: post.id,
                    user_id: currentUser.id,
                    content: text,
                })
                .select()
                .single();

            if (error) throw error;

            setComments((prev) =>
                prev.map((c) =>
                    c.id === optimistic.id
                        ? { ...optimistic, id: data.id, created_at: data.created_at, __pending: false }
                        : c
                )
            );
            onCountChange?.(post.id, +1);
        } catch (err) {
            console.error("Add comment failed:", err);
            toast.error("Failed to post comment");
            setComments((prev) => prev.filter((c) => c.id !== optimistic.id));
            setDraft(text);
        } finally {
            setSending(false);
        }
    };

    const handleDelete = async (commentId: any) => {
        if (!confirm("Delete this comment?")) return;
        const prev = comments;
        setComments((c) => c.filter((x) => x.id !== commentId));
        try {
            const { error } = await supabase
                .from("daily_post_comments")
                .delete()
                .eq("id", commentId);
            if (error) throw error;
            onCountChange?.(post.id, -1);
        } catch (err) {
            console.error("Delete comment failed:", err);
            toast.error("Couldn't delete comment");
            setComments(prev);
        }
    };

    return (
        <CenteredModal open={true} onClose={onClose} maxWidthClass="max-w-lg">
            <div className="flex flex-col max-h-[75vh] rounded-2xl overflow-hidden bg-white dark:bg-[#161b22]">
                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-white/10 shrink-0">
                    <div className="flex items-center gap-2">
                        <MessageCircle className="w-4 h-4 text-blue-500" />
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                            Comments ({comments.length})
                        </h3>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                        aria-label="Close comments"
                    >
                        <X className="w-4 h-4 text-slate-500" />
                    </button>
                </div>

                <div
                    ref={listRef}
                    className="flex-1 overflow-y-auto px-4 py-3 space-y-3 min-h-[200px]"
                >
                    {loading ? (
                        <div className="space-y-2">
                            {[1, 2, 3].map((i) => (
                                <div
                                    key={i}
                                    className="h-12 rounded-xl bg-slate-100 dark:bg-white/5 animate-pulse"
                                />
                            ))}
                        </div>
                    ) : comments.length === 0 ? (
                        <p className="text-center text-xs text-slate-400 py-8">
                            No comments yet. Be the first to say something.
                        </p>
                    ) : (
                        comments.map((c) => (
                            <div key={c.id} className="flex gap-2.5 group">
                                <div className="h-8 w-8 rounded-full overflow-hidden shrink-0 bg-slate-200 dark:bg-slate-800 flex items-center justify-center">
                                    {c.profile?.avatar_url ? (
                                        <img
                                            src={c.profile.avatar_url}
                                            alt=""
                                            className="h-full w-full object-cover"
                                        />
                                    ) : (
                                        <span className="text-[10px] font-bold text-slate-500">
                                            {c.profile?.username?.charAt(0)?.toUpperCase() || "?"}
                                        </span>
                                    )}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                        <span className="text-[12px] font-bold text-slate-900 dark:text-white truncate">
                                            {c.profile?.name || "Unknown"}
                                        </span>
                                        <span className="text-[10px] text-slate-400 shrink-0">
                                            {formatDistanceToNow(new Date(c.created_at), {
                                                addSuffix: true,
                                            })}
                                        </span>
                                        {c.__pending && (
                                            <span className="text-[9px] text-slate-400">…</span>
                                        )}
                                    </div>
                                    <p className="text-[13px] text-slate-700 dark:text-slate-300 leading-snug break-words">
                                        {c.content}
                                    </p>
                                </div>
                                {currentUser?.id === c.user_id && !c.__pending && (
                                    <button
                                        onClick={() => handleDelete(c.id)}
                                        className="opacity-0 group-hover:opacity-100 transition-opacity p-1 text-slate-400 hover:text-red-500"
                                        aria-label="Delete comment"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                )}
                            </div>
                        ))
                    )}
                </div>

                <div className="border-t border-slate-100 dark:border-white/10 p-3 flex items-center gap-2 shrink-0">
                    <input
                        type="text"
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && handleSend()}
                        placeholder="Write a comment…"
                        maxLength={2000}
                        className="flex-1 px-3 py-2 rounded-full bg-slate-100 dark:bg-white/5 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500/40"
                    />
                    <button
                        onClick={handleSend}
                        disabled={!draft.trim() || sending}
                        className="h-9 w-9 rounded-full bg-blue-600 hover:bg-blue-700 disabled:opacity-40 flex items-center justify-center transition-colors"
                        aria-label="Send comment"
                    >
                        {sending ? (
                            <Loader2 className="w-4 h-4 text-white animate-spin" />
                        ) : (
                            <Send className="w-4 h-4 text-white" />
                        )}
                    </button>
                </div>
            </div>
        </CenteredModal>
    );
}