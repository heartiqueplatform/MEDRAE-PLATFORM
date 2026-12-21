import { memo } from "react";
import { Send, MessageCircle } from "lucide-react";
import { CenteredModal } from "@/components/ui/CenteredModal";
import { OfflineBanner } from "./OfflineBanner";
import { EMOTION_CONFIG } from "../constants";
import type { StudentMessage } from "../types";

export const CommunityFeedModal = memo(({
    messages, isLoading, isOnline, pendingCount,
    onClose, onLike, onShareFeeling, onOpenThread,
}: {
    messages: StudentMessage[];
    isLoading: boolean;
    isOnline: boolean;
    pendingCount: number;
    onClose: () => void;
    onLike: (id: string) => void;
    onShareFeeling: () => void;
    onOpenThread: (msg: StudentMessage) => void;
}) => {
    return (
        <CenteredModal
            open
            onClose={onClose}
            title="Community pulse"
            subtitle="Real feelings from real students"
            maxWidthClass="max-w-md"
            maxHeight="90vh"
        >
            {!isOnline && <OfflineBanner pendingCount={pendingCount} />}

            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
                {isLoading && messages.length === 0 && (
                    <>
                        {[0, 1, 2].map((i) => (
                            <div key={i} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 animate-pulse">
                                <div className="h-2.5 w-20 bg-slate-200 dark:bg-slate-700 rounded mb-2.5" />
                                <div className="h-2.5 w-full bg-slate-200 dark:bg-slate-700 rounded mb-1.5" />
                                <div className="h-2.5 w-2/3 bg-slate-200 dark:bg-slate-700 rounded" />
                            </div>
                        ))}
                    </>
                )}

                {!isLoading && messages.length === 0 && (
                    <div className="text-center py-12">
                        <p className="text-[13px] text-slate-500 dark:text-slate-400">
                            No messages yet. Be the first.
                        </p>
                    </div>
                )}

                {messages.map((msg) => {
                    const cfg = EMOTION_CONFIG[msg.emotion_type] ?? EMOTION_CONFIG.motivated;
                    const replyCount = msg.reply_count ?? 0;
                    return (
                        <div
                            key={msg.id}
                            className={`p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 ${msg.pending ? "opacity-60" : ""}`}
                        >
                            <button
                                onClick={() => !msg.pending && onOpenThread(msg)}
                                className="w-full text-left"
                            >
                                <div className="flex items-center gap-2 mb-1.5">
                                    <span className="text-base leading-none">{cfg.emoji}</span>
                                    <span className="text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 truncate">
                                        {msg.display_name}
                                    </span>
                                    <span className="text-[9.5px] text-slate-400 dark:text-slate-500 ml-auto tabular-nums">
                                        {msg.pending
                                            ? "sending…"
                                            : new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                                    </span>
                                </div>

                                <p className="text-[12.5px] text-slate-700 dark:text-slate-200 leading-relaxed break-words">
                                    {msg.message}
                                </p>
                            </button>

                            <div className="mt-2.5 flex items-center justify-between">
                                <span className="text-[9px] uppercase tracking-wider font-semibold text-slate-400 dark:text-slate-500">
                                    {cfg.label}
                                </span>
                                <div className="flex items-center gap-3">
                                    {replyCount > 0 && (
                                        <button
                                            onClick={() => !msg.pending && onOpenThread(msg)}
                                            className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-amber-500 flex items-center gap-1 transition-colors"
                                        >
                                            <MessageCircle size={12} />
                                            {replyCount}
                                        </button>
                                    )}
                                    <button
                                        onClick={() => onLike(msg.id)}
                                        disabled={msg.pending}
                                        className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-red-500 disabled:opacity-40 transition-colors"
                                    >
                                        ♥ {msg.likes_count || 0}
                                    </button>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800">
                <button
                    onClick={onShareFeeling}
                    className="w-full h-10 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold text-[12.5px] flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
                >
                    <Send size={13} />
                    Share your feeling
                </button>
            </div>
        </CenteredModal>
    );
});
CommunityFeedModal.displayName = "CommunityFeedModal";