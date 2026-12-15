// src/pages/last-minute/reader/components/ReaderAside.tsx

import { useEffect, useRef } from "react";
import {
    CheckCircle2, CircleDot, X, Heart, MessageCircle, Share2,
    Send, Trash2, CornerDownRight, Loader2, BookOpen,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { UserAvatar } from "@/components/ui/avatar";
import { REASON_OPTIONS } from "../readerTypes";
import type { Comment, Q, Reveal } from "../readerTypes";

interface Props {
    current: Q;
    reveal: Reveal | undefined;
    explanationFor: string | null;
    setExplanationFor: (id: string | null) => void;
    reflectionFor: string | null;
    setReflectionFor: (id: string | null) => void;
    pendingReflection: Record<string, boolean>;
    setPendingReflection: (fn: (prev: Record<string, boolean>) => Record<string, boolean>) => void;
    selectedReason: Record<string, string | null>;
    setSelectedReason: (fn: (prev: Record<string, string | null>) => Record<string, string | null>) => void;
    qLiked: Record<string, boolean>;
    qLikes: Record<string, number>;
    qComments: Record<string, number>;
    qShares: Record<string, number>;
    showQComments: boolean;
    setShowQComments: (fn: (s: boolean) => boolean) => void;
    qCommentsList: Comment[];
    qCommentsLoading: boolean;
    qCommentBody: string;
    setQCommentBody: (s: string) => void;
    qCommentSending: boolean;
    qReplyTo: Comment | null;
    setQReplyTo: (c: Comment | null) => void;
    topLevelComments: Comment[];
    repliesFor: (id: string) => Comment[];
    userId: string | undefined;
    onSubmitComment: () => void;
    onDeleteComment: (id: string) => void;
    onToggleLike: () => void;
    onShare: () => void;
    answered: string | undefined;
}

export function ReaderAside({
    current, reveal, explanationFor, setExplanationFor,
    reflectionFor, setReflectionFor, pendingReflection, setPendingReflection,
    selectedReason, setSelectedReason,
    qLiked, qLikes, qComments, qShares, showQComments, setShowQComments,
    qCommentsList, qCommentsLoading, qCommentBody, setQCommentBody,
    qCommentSending, qReplyTo, setQReplyTo, topLevelComments, repliesFor,
    userId, onSubmitComment, onDeleteComment, onToggleLike, onShare, answered,
}: Props) {
    return (
        <aside className="flex flex-col gap-3 lg:sticky lg:top-4 lg:self-start lg:max-h-[calc(100dvh-140px)] lg:overflow-y-auto custom-scrollbar">
            {reveal && explanationFor === current.id && (
                <div className={cn(
                    "rounded-xl px-4 py-3.5 animate-[fadeIn_180ms_ease-out]",
                    reveal.is_correct ? "bg-emerald-500/8 dark:bg-emerald-500/10" : "bg-rose-500/8 dark:bg-rose-500/10"
                )}>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2">
                            {reveal.is_correct ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <CircleDot className="h-4 w-4 text-rose-500" />}
                            <p className={cn(
                                "text-[11px] font-bold uppercase tracking-wider",
                                reveal.is_correct ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                            )}>
                                {reveal.is_correct ? "Correct" : `Correct answer: ${reveal.correct_answer}`}
                            </p>
                        </div>
                        <button onClick={() => setExplanationFor(null)} aria-label="Close" className="p-1 rounded hover:bg-muted/60 transition-colors">
                            <X className="h-3.5 w-3.5 text-muted-foreground" />
                        </button>
                    </div>
                    {reveal.explanation && (
                        <p className="text-sm text-foreground/90 leading-relaxed whitespace-pre-line">{reveal.explanation}</p>
                    )}
                </div>
            )}

            {reveal && !reveal.is_correct && reflectionFor === current.id && !selectedReason[current.id] && (
                <div className="rounded-xl bg-amber-500/5 dark:bg-amber-500/10 px-4 py-3.5 animate-[fadeIn_180ms_ease-out]">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 mb-2">
                        Why did you miss this?
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                        {REASON_OPTIONS.map((reason) => (
                            <button
                                key={reason}
                                onClick={() => {
                                    setSelectedReason((prev) => ({ ...prev, [current.id]: reason }));
                                    setPendingReflection((prev) => {
                                        const next = { ...prev }; delete next[current.id]; return next;
                                    });
                                    setReflectionFor(null);
                                }}
                                className="px-3 py-2 rounded-lg bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-amber-950/30 active:scale-[0.98] transition-all"
                            >
                                {reason}
                            </button>
                        ))}
                    </div>
                    <button onClick={() => setReflectionFor(null)} className="mt-2 text-[11px] text-muted-foreground hover:text-foreground transition-colors">
                        Skip
                    </button>
                </div>
            )}

            <div className="rounded-xl bg-card/40 px-2 py-2">
                <div className="flex items-center gap-1">
                    <button
                        onClick={onToggleLike}
                        className={cn(
                            "flex items-center gap-1.5 h-9 px-3 rounded-full text-[12px] font-semibold transition-colors",
                            qLiked[current.id] ? "bg-rose-500/10 text-rose-600 dark:text-rose-400" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                        )}
                    >
                        <Heart size={15} fill={qLiked[current.id] ? "currentColor" : "none"} />
                        <span className="tabular-nums">{qLikes[current.id] ?? 0}</span>
                    </button>
                    <button
                        onClick={() => setShowQComments((s) => !s)}
                        className={cn(
                            "flex items-center gap-1.5 h-9 px-3 rounded-full text-[12px] font-semibold transition-colors",
                            showQComments ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                        )}
                    >
                        <MessageCircle size={15} />
                        <span className="tabular-nums">{qComments[current.id] ?? 0}</span>
                    </button>
                    <button
                        onClick={onShare}
                        className="flex items-center gap-1.5 h-9 px-3 rounded-full text-[12px] font-semibold text-muted-foreground hover:bg-muted/60 hover:text-foreground transition-colors"
                    >
                        <Share2 size={15} />
                        <span className="tabular-nums">{qShares[current.id] ?? 0}</span>
                    </button>
                </div>
            </div>

            {showQComments && (
                <div className="rounded-xl bg-card/40 px-3 py-3 animate-[fadeIn_180ms_ease-out]">
                    <div className="flex items-start gap-2 mb-3">
                        <UserAvatar
                            src={null}
                            name={(userId ?? "U")}
                            size="xs"
                            className="!w-7 !h-7 shrink-0"
                        />
                        <div className="flex-1">
                            {qReplyTo && (
                                <div className="mb-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                                    <CornerDownRight className="h-3 w-3" />
                                    Replying to {qReplyTo.author_name ?? "user"}
                                    <button onClick={() => setQReplyTo(null)} className="ml-1 text-rose-600 hover:underline">cancel</button>
                                </div>
                            )}
                            <textarea
                                value={qCommentBody}
                                onChange={(e) => setQCommentBody(e.target.value)}
                                placeholder={qReplyTo ? `Reply to ${qReplyTo.author_name ?? "user"}…` : "Add a comment…"}
                                rows={2}
                                maxLength={1000}
                                className="w-full bg-muted/40 rounded-lg px-3 py-2 text-[13px] outline-none focus:ring-1 focus:ring-primary/40 resize-none"
                            />
                            <div className="flex items-center justify-end gap-2 mt-1.5">
                                <button onClick={() => { setQCommentBody(""); setQReplyTo(null); }} className="h-8 px-3 rounded-lg text-[12px] font-semibold text-muted-foreground hover:bg-muted">
                                    Cancel
                                </button>
                                <button
                                    onClick={onSubmitComment}
                                    disabled={!qCommentBody.trim() || qCommentSending}
                                    className="h-8 px-3 rounded-lg text-[12px] font-bold bg-primary text-primary-foreground disabled:opacity-40 flex items-center gap-1"
                                >
                                    {qCommentSending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
                                    Post
                                </button>
                            </div>
                        </div>
                    </div>
                    {qCommentsLoading ? (
                        <div className="py-6 text-center text-[12px] text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin mx-auto" />
                        </div>
                    ) : topLevelComments.length === 0 ? (
                        <p className="py-4 text-center text-[12px] text-muted-foreground">No comments yet. Be the first.</p>
                    ) : (
                        <div className="space-y-3">
                            {topLevelComments.map((c) => (
                                <div key={c.id} className="flex items-start gap-2">
                                    <UserAvatar
                                        src={c.author_avatar}
                                        name={c.author_name || "User"}
                                        size="xs"
                                        className="!w-7 !h-7 shrink-0"
                                    />
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2">
                                            <span className="text-[12px] font-bold truncate">{c.author_name ?? "User"}</span>
                                            <span className="text-[10px] text-muted-foreground">{new Date(c.created_at).toLocaleDateString()}</span>
                                            {c.user_id === userId && (
                                                <button onClick={() => onDeleteComment(c.id)} className="ml-auto p-1 rounded hover:bg-muted text-muted-foreground" aria-label="Delete">
                                                    <Trash2 className="h-3 w-3" />
                                                </button>
                                            )}
                                        </div>
                                        <p className="text-[13px] leading-relaxed mt-0.5 whitespace-pre-line break-words">{c.body}</p>
                                        <button onClick={() => setQReplyTo(c)} className="mt-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground">Reply</button>
                                        {repliesFor(c.id).map((r) => (
                                            <div key={r.id} className="mt-2 pl-3 border-l border-border/40 flex items-start gap-2">
                                                <UserAvatar
                                                    src={r.author_avatar}
                                                    name={r.author_name || "User"}
                                                    size="xs"
                                                    className="!w-6 !h-6 shrink-0"
                                                />
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-[11px] font-bold truncate">{r.author_name ?? "User"}</span>
                                                        <span className="text-[10px] text-muted-foreground">{new Date(r.created_at).toLocaleDateString()}</span>
                                                    </div>
                                                    <p className="text-[12px] leading-relaxed mt-0.5 whitespace-pre-line break-words">{r.body}</p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {answered && (
                <button
                    onClick={() => setExplanationFor(current.id)}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-card/40 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors"
                >
                    <BookOpen className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                    {explanationFor === current.id ? "Hide rationale" : "Show rationale"}
                </button>
            )}
        </aside>
    );
}