import { memo, useEffect, useState } from "react";
import { Send, ArrowLeft, WifiOff } from "lucide-react";
import { CenteredModal } from "@/components/ui/CenteredModal";
import { EMOTION_CONFIG, REPLY_PLACEHOLDER } from "../constants";
import type { StudentMessage, MessageReply } from "../types";

export const MessageThreadModal = memo(({
    post, replies, isLoadingReplies, isOnline,
    onClose, onBack, onLoad, onPostReply, onLikeReply,
}: {
    post: StudentMessage;
    replies: MessageReply[];
    isLoadingReplies: boolean;
    isOnline: boolean;
    onClose: () => void;
    onBack: () => void;
    onLoad: () => void;
    onPostReply: (text: string, isAnonymous: boolean) => Promise<void>;
    onLikeReply: (replyId: string) => void;
}) => {
    const [text, setText] = useState("");
    const [anon, setAnon] = useState(true);
    const [submitting, setSubmitting] = useState(false);

    // Load once per post id — not on every render.
    useEffect(() => {
        onLoad();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [post.id]);

    const cfg = EMOTION_CONFIG[post.emotion_type] ?? EMOTION_CONFIG.motivated;
    const placeholder = REPLY_PLACEHOLDER[post.emotion_type] ?? "Write a reply…";

    const submit = async () => {
        if (!text.trim() || submitting) return;
        setSubmitting(true);
        try {
            await onPostReply(text, anon);
            setText("");
        } finally {
            setSubmitting(false);
        }
    };

    const showLoading = isLoadingReplies && replies.length === 0;
    const showEmpty = !isLoadingReplies && replies.length === 0;

    return (
        <CenteredModal open onClose={onClose} hideHeader maxWidthClass="max-w-md" maxHeight="90vh">
            {!isOnline && (
                <div className="px-4 py-1.5 bg-amber-50 dark:bg-amber-950/30 flex items-center justify-center gap-2">
                    <WifiOff size={12} className="text-amber-600 dark:text-amber-400" />
                    <p className="text-[10.5px] text-amber-700 dark:text-amber-300">
                        Offline · replies will sync when you reconnect
                    </p>
                </div>
            )}

            <div className="flex items-center gap-2 px-4 pt-4 pb-3 shrink-0">
                <button onClick={onBack} className="p-1.5 -ml-1 rounded-full hover:bg-slate-100 dark:hover:bg-white/10" aria-label="Back">
                    <ArrowLeft size={16} />
                </button>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Replies</h2>
            </div>

            <div className="flex-1 overflow-y-auto px-4 pb-3 space-y-3">
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50">
                    <div className="flex items-center gap-2 mb-1.5">
                        <span className="text-base leading-none">{cfg.emoji}</span>
                        <span className="text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 truncate">
                            {post.display_name}
                        </span>
                    </div>
                    <p className="text-[12.5px] text-slate-700 dark:text-slate-200 leading-relaxed break-words">
                        {post.message}
                    </p>
                </div>

                {showLoading && (
                    <div className="text-center py-6 text-[12px] text-slate-400">Loading replies…</div>
                )}
                {showEmpty && (
                    <div className="text-center py-6 text-[12px] text-slate-400">
                        No replies yet. Be the first.
                    </div>
                )}
                {replies.map((r) => (
                    <div key={r.id} className={`p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 ${r.pending ? "opacity-60" : ""}`}>
                        <div className="flex items-center gap-2 mb-1">
                            <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 truncate">
                                {r.display_name}
                            </span>
                            <span className="text-[9.5px] text-slate-400 ml-auto tabular-nums">
                                {r.pending ? "sending…" : new Date(r.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            </span>
                        </div>
                        <p className="text-[12px] text-slate-700 dark:text-slate-200 leading-relaxed break-words">
                            {r.reply_text}
                        </p>
                        <div className="mt-1.5 flex items-center justify-end">
                            <button
                                onClick={() => onLikeReply(r.id)}
                                disabled={r.pending}
                                className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-red-500 disabled:opacity-40 transition-colors"
                            >
                                ♥ {r.likes_count || 0}
                            </button>
                        </div>
                    </div>
                ))}
            </div>

            <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <textarea
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder={placeholder}
                    maxLength={280}
                    rows={2}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-[12.5px] resize-none focus:outline-none focus:ring-2 focus:ring-amber-500 transition-all leading-relaxed"
                />
                <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={anon}
                            onChange={(e) => setAnon(e.target.checked)}
                            className="w-3.5 h-3.5 rounded accent-amber-500"
                        />
                        <span className="text-[11px] text-slate-600 dark:text-slate-400">Reply anonymously</span>
                    </label>
                    <span className="text-[9.5px] text-slate-400 tabular-nums">{text.length}/280</span>
                </div>
                <button
                    onClick={submit}
                    disabled={!text.trim() || submitting}
                    className="w-full h-10 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold text-[12.5px] flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform disabled:opacity-40 disabled:cursor-not-allowed"
                >
                    <Send size={13} />
                    {submitting ? "Posting…" : isOnline ? "Post reply" : "Save for later"}
                </button>
            </div>
        </CenteredModal>
    );
});
MessageThreadModal.displayName = "MessageThreadModal";