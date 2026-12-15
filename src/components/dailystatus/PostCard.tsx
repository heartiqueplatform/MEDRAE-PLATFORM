// src/components/dailystatus/PostCard.tsx
import { memo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { formatDistanceToNow } from "date-fns";
import {
    ChevronDown,
    Clock,
    Eye,
    Heart,
    Infinity as InfinityIcon,
    MapPin,
    MessageCircle,
    School,
    Trash2,
} from "lucide-react";
import { formatCount } from "./helpers";
import { PostImage } from "./PostImage";

interface PostCardProps {
    post: any;
    index: number;
    isMine: boolean;
    openProfileId: number | null;
    editingDurationPostId: number | null;
    savingDuration: boolean;
    setPostRef: (el: HTMLDivElement | null) => void;
    setOpenProfileId: (id: number | null) => void;
    setCommentsForPost: (post: any) => void;
    setFullscreenImage: (url: string | null) => void;
    setEditingDurationPostId: (id: number | null) => void;
    handleToggleLike: (postId: number, currentlyLiked: boolean) => void;
    handleDeletePost: (postId: number, postUserId: string) => void;
    handleDurationChange: (post: any, newDuration: string) => void;
}

export const PostCard = memo(function PostCard({
    post,
    isMine,
    openProfileId,
    editingDurationPostId,
    savingDuration,
    setPostRef,
    setOpenProfileId,
    setCommentsForPost,
    setFullscreenImage,
    setEditingDurationPostId,
    handleToggleLike,
    handleDeletePost,
    handleDurationChange,
}: PostCardProps) {
    const isForever = post.is_forever || post.duration === "forever";

    return (
        <motion.div
            ref={setPostRef}
            data-post-id={post.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="group relative bg-white dark:bg-muted/30 sm:bg-transparent sm:dark:bg-transparent border-0 sm:border-0 last:border-0 overflow-hidden sm:overflow-visible"
        >
            <div className="flex flex-col">
                {/* Header */}
                <div className="flex items-center justify-between p-4 pb-2">
                    <div className="flex items-center gap-3">
                        <div className="relative">
                            <button
                                onClick={() =>
                                    setOpenProfileId(
                                        openProfileId === post.id ? null : post.id
                                    )
                                }
                                className="block h-10 w-10 rounded-full overflow-hidden border-0 shadow-none"
                            >
                                {post.profiles?.avatar_url ? (
                                    <img
                                        src={post.profiles.avatar_url}
                                        className="h-full w-full object-cover"
                                        alt="avatar"
                                    />
                                ) : (
                                    <div className="h-full w-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center font-bold text-slate-500 text-xs">
                                        {post.profiles?.username
                                            ?.charAt(0)
                                            .toUpperCase()}
                                    </div>
                                )}
                            </button>

                            <AnimatePresence>
                                {openProfileId === post.id && (
                                    <motion.div
                                        initial={{ opacity: 0, y: 10 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, y: 10 }}
                                        className="absolute left-0 top-full mt-2 z-50 w-56 p-4 rounded-2xl bg-white/95 dark:bg-muted/70 backdrop-blur-xl border-0 shadow-2xl"
                                    >
                                        <div className="space-y-2">
                                            <p className="text-sm dark:text-white truncate">
                                                {post.profiles?.name}
                                            </p>
                                            <p className="text-[10px] font-bold text-blue-500 uppercase">
                                                @{post.profiles?.username}
                                            </p>
                                            <div className="pt-2 space-y-1.5">
                                                <div className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                                                    <School className="w-3 h-3" />{" "}
                                                    {post.profiles?.institution ||
                                                        "Medical Student"}
                                                </div>
                                                <div className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                                                    <MapPin className="w-3 h-3" />{" "}
                                                    {post.profiles?.county || "Kenya"}
                                                </div>
                                            </div>
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>

                        <div className="flex flex-col">
                            <span className="text-sm dark:text-white leading-tight inline-flex items-center gap-1.5">
                                {post.profiles?.name}
                                {isMine && (
                                    <span className="text-[8px] uppercase tracking-widest font-bold text-blue-500/80 bg-blue-500/10 px-1.5 py-0.5 rounded">
                                        You
                                    </span>
                                )}
                            </span>
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">
                                {formatDistanceToNow(
                                    new Date(post.created_at),
                                    { addSuffix: true }
                                )}
                            </span>
                        </div>
                    </div>

                    {isMine && (
                        <button
                            onClick={() =>
                                handleDeletePost(post.id, post.user_id)
                            }
                            className="p-1.5 text-slate-300 hover:text-red-500 transition-colors"
                        >
                            <Trash2 className="w-4 h-4" />
                        </button>
                    )}
                </div>

                {/* Body */}
                {post.content && (
                    <div className="px-4 pb-3">
                        <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                            {post.content}
                        </p>
                    </div>
                )}

                {/* Image */}
                {post.image_url && (
                    <div className="relative flex items-center justify-center overflow-hidden py-2 sm:py-3">
                        <PostImage
                            src={post.image_url}
                            alt="status"
                            onClick={() => setFullscreenImage(post.image_url)}
                        />
                    </div>
                )}

                {/* Action bar */}
                <div className="px-4 py-2 flex items-center gap-1">
                    <button
                        onClick={() =>
                            handleToggleLike(post.id, post.liked_by_me)
                        }
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full transition-all active:scale-95 ${post.liked_by_me
                            ? "text-red-500 bg-red-500/10"
                            : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5"
                            }`}
                        aria-label={post.liked_by_me ? "Unlike" : "Like"}
                    >
                        <Heart
                            className={`w-4 h-4 transition-transform ${post.liked_by_me
                                ? "fill-current scale-110"
                                : ""
                                }`}
                        />
                        <span className="text-xs font-bold tabular-nums">
                            {formatCount(post.like_count)}
                        </span>
                    </button>

                    <button
                        onClick={() => setCommentsForPost(post)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 transition-all active:scale-95"
                        aria-label="Comments"
                    >
                        <MessageCircle className="w-4 h-4" />
                        <span className="text-xs font-bold tabular-nums">
                            {formatCount(post.comment_count)}
                        </span>
                    </button>

                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-slate-500 dark:text-slate-400">
                        <Eye className="w-4 h-4" />
                        <span className="text-xs font-bold tabular-nums">
                            {formatCount(post.view_count)}
                        </span>
                    </div>

                    <div className="flex-1" />

                    {isMine ? (
                        <div className="relative">
                            <button
                                onClick={() =>
                                    setEditingDurationPostId(
                                        editingDurationPostId === post.id ? null : post.id
                                    )
                                }
                                className="flex items-center gap-1.5 px-2 py-1 bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 rounded-full transition-colors"
                                aria-label="Change post duration"
                            >
                                {isForever ? (
                                    <>
                                        <InfinityIcon className="w-3 h-3 text-emerald-500" />
                                        <span className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-widest">
                                            Forever
                                        </span>
                                    </>
                                ) : (
                                    <>
                                        <Clock className="w-3 h-3 text-slate-400" />
                                        <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">
                                            Expires{" "}
                                            {post.expires_at
                                                ? new Date(post.expires_at).toLocaleDateString()
                                                : "—"}
                                        </span>
                                    </>
                                )}
                                <ChevronDown className="w-2.5 h-2.5 text-slate-400" />
                            </button>

                            <AnimatePresence>
                                {editingDurationPostId === post.id && (
                                    <>
                                        <div
                                            className="fixed inset-0 z-40"
                                            onClick={() => setEditingDurationPostId(null)}
                                        />
                                        <motion.div
                                            initial={{ opacity: 0, y: -6, scale: 0.96 }}
                                            animate={{ opacity: 1, y: 0, scale: 1 }}
                                            exit={{ opacity: 0, y: -6, scale: 0.96 }}
                                            transition={{ duration: 0.15 }}
                                            className="absolute right-0 bottom-full mb-1.5 z-50 w-44 rounded-xl bg-white dark:bg-[#1f2630] shadow-none ring-0 overflow-hidden"
                                        >
                                            <div className="px-3 py-2 border-0">
                                                <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                                    Change duration
                                                </p>
                                            </div>
                                            {[
                                                { v: "24h", label: "24 Hours" },
                                                { v: "1w", label: "1 Week" },
                                                { v: "1m", label: "1 Month" },
                                                { v: "3m", label: "3 Months" },
                                                { v: "forever", label: "Forever" },
                                            ].map((opt) => {
                                                const isActive = post.duration === opt.v;
                                                return (
                                                    <button
                                                        key={opt.v}
                                                        onClick={() =>
                                                            !savingDuration && handleDurationChange(post, opt.v)
                                                        }
                                                        disabled={savingDuration}
                                                        className={`w-full flex items-center justify-between px-3 py-2 text-left text-xs font-semibold transition-colors ${isActive
                                                            ? "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10"
                                                            : "text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"
                                                            } disabled:opacity-50`}
                                                    >
                                                        <span className="flex items-center gap-1.5">
                                                            {opt.v === "forever" ? (
                                                                <InfinityIcon className="w-3 h-3" />
                                                            ) : (
                                                                <Clock className="w-3 h-3" />
                                                            )}
                                                            {opt.label}
                                                        </span>
                                                        {isActive && <span className="text-[9px]">Current</span>}
                                                    </button>
                                                );
                                            })}
                                        </motion.div>
                                    </>
                                )}
                            </AnimatePresence>
                        </div>
                    ) : (
                        <div className="flex items-center gap-1.5 px-2 py-1 bg-slate-100 dark:bg-white/5 rounded-full">
                            {isForever ? (
                                <>
                                    <InfinityIcon className="w-3 h-3 text-emerald-500" />
                                    <span className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-widest">
                                        Forever
                                    </span>
                                </>
                            ) : (
                                <>
                                    <Clock className="w-3 h-3 text-slate-400" />
                                    <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">
                                        Expires{" "}
                                        {post.expires_at
                                            ? new Date(post.expires_at).toLocaleDateString()
                                            : "—"}
                                    </span>
                                </>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </motion.div>
    );
});