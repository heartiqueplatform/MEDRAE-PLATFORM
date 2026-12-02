// src/features/medtube/MedTubePlayer.tsx
import { useEffect, useState, useRef, useCallback } from "react";
import { supabase } from "@/lib/supabaseClient";
import {
    Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
    Play, Eye, Heart, Clock, Trash2, Send, Loader2,
} from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { useSession } from "@supabase/auth-helpers-react";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { formatViews, formatDate } from "./constants";
import type { Video } from "./types";

// ═══════════════════════════════════════════════════════════════
// Hover prefetch cache — one Map, cleared on video change
// ═══════════════════════════════════════════════════════════════
const prefetchedComments = new Set<string>();

function prefetchCommentsCount(videoId: string) {
    if (prefetchedComments.has(videoId)) return;
    prefetchedComments.add(videoId);
    // Fire-and-forget — warms Postgres + browser cache
    supabase
        .from("user_comments")
        .select("id", { count: "exact", head: true })
        .eq("video_id", videoId)
        .then(() => { });
}

// ═══════════════════════════════════════════════════════════════
// VIDEO PLAYER — used on watch page + hover preview
// ═══════════════════════════════════════════════════════════════
interface VideoPlayerProps {
    video: Pick<Video, "embed_type" | "embed_id" | "embed_url" | "title">;
    autoPlay?: boolean;
    muted?: boolean;
    onPlay?: () => void;
    className?: string;
}

export const VideoPlayer = ({
    video, autoPlay = false, muted = false, onPlay, className = "",
}: VideoPlayerProps) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        if (video.embed_type === "direct" && videoRef.current && autoPlay) {
            videoRef.current.play().catch((e) => console.log("Auto-play prevented:", e));
        }
    }, [autoPlay, video.embed_type]);

    if (video.embed_type === "youtube" && video.embed_id) {
        const params = new URLSearchParams();
        if (autoPlay) params.set("autoplay", "1");
        if (muted) params.set("mute", "1");
        const qs = params.toString();
        return (
            <div className={`relative w-full h-full ${className}`}>
                {isLoading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/40 z-10">
                        <div className="w-10 h-10 border-4 border-white border-t-transparent rounded-full animate-spin" />
                    </div>
                )}
                <iframe
                    className="w-full h-full"
                    src={`https://www.youtube.com/embed/${video.embed_id}${qs ? `?${qs}` : ""}`}
                    title={video.title}
                    frameBorder="0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    onLoad={() => setIsLoading(false)}
                />
            </div>
        );
    }

    if (video.embed_type === "vimeo" && video.embed_id) {
        const params = new URLSearchParams();
        if (autoPlay) params.set("autoplay", "1");
        if (muted) params.set("muted", "1");
        const qs = params.toString();
        return (
            <div className={`relative w-full h-full ${className}`}>
                {isLoading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/40 z-10">
                        <div className="w-10 h-10 border-4 border-white border-t-transparent rounded-full animate-spin" />
                    </div>
                )}
                <iframe
                    className="w-full h-full"
                    src={`https://player.vimeo.com/video/${video.embed_id}${qs ? `?${qs}` : ""}`}
                    title={video.title}
                    frameBorder="0"
                    allow="autoplay; fullscreen; picture-in-picture"
                    allowFullScreen
                    onLoad={() => setIsLoading(false)}
                />
            </div>
        );
    }

    if (video.embed_type === "direct" && video.embed_url) {
        return (
            <div className={`relative w-full h-full ${className}`}>
                {isLoading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/40 z-10">
                        <div className="w-10 h-10 border-4 border-white border-t-transparent rounded-full animate-spin" />
                    </div>
                )}
                <video
                    ref={videoRef}
                    className="w-full h-full object-contain bg-black"
                    controls
                    autoPlay={autoPlay}
                    muted={muted}
                    onLoadedData={() => setIsLoading(false)}
                    onPlay={onPlay}
                >
                    <source src={video.embed_url} />
                    Your browser does not support the video tag.
                </video>
            </div>
        );
    }

    return (
        <div
            className={`w-full h-full bg-black flex items-center justify-center text-white text-center p-4 ${className}`}
        >
            <div>
                <p className="mb-2">Video preview not available</p>
                {video.embed_url && (
                    <a
                        href={video.embed_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-400 underline text-sm"
                    >
                        Open video in new tab
                    </a>
                )}
            </div>
        </div>
    );
};

// ═══════════════════════════════════════════════════════════════
// VIDEO THUMBNAIL — image only, lazy loaded, supports priority
// ═══════════════════════════════════════════════════════════════
interface VideoThumbnailProps {
    video: Pick<Video, "embed_type" | "embed_id" | "embed_url" | "title"> & {
        poster_url?: string | null;
    };
    priority?: boolean;
    className?: string;
}

const getThumbnailUrl = (video: VideoThumbnailProps["video"]): string | null => {
    if (video.poster_url) return video.poster_url;
    if (video.embed_type === "youtube" && video.embed_id) {
        return `https://img.youtube.com/vi/${video.embed_id}/hqdefault.jpg`;
    }
    if (video.embed_type === "vimeo" && video.embed_id) {
        return `https://vumbnail.com/${video.embed_id}.jpg`;
    }
    return null;
};

export const VideoThumbnail = ({
    video,
    priority = false,
    className = "",
}: VideoThumbnailProps) => {
    const [imgError, setImgError] = useState(false);
    const [loaded, setLoaded] = useState(false);
    const thumb = getThumbnailUrl(video);

    if (thumb && !imgError) {
        return (
            <div className={`relative w-full h-full bg-gh-l-hover dark:bg-gh-hover ${className}`}>
                {!loaded && (
                    <div className="absolute inset-0 animate-pulse bg-gh-l-hover dark:bg-gh-hover" />
                )}
                <img
                    src={thumb}
                    alt={video.title}
                    loading={priority ? "eager" : "lazy"}
                    fetchPriority={priority ? "high" : "auto"}
                    decoding="async"
                    onError={() => setImgError(true)}
                    onLoad={() => setLoaded(true)}
                    className={`w-full h-full object-cover transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"
                        }`}
                />
            </div>
        );
    }

    if (video.embed_type === "direct" && video.embed_url) {
        return (
            <video
                className={`w-full h-full object-cover bg-black ${className}`}
                preload="metadata"
                muted
                playsInline
            >
                <source src={`${video.embed_url}#t=0.1`} />
            </video>
        );
    }

    return (
        <div
            className={`w-full h-full bg-gh-l-hover dark:bg-gh-hover flex items-center justify-center text-gh-l-muted dark:text-gh-muted ${className}`}
        >
            <Play className="h-8 w-8" />
        </div>
    );
};

// ═══════════════════════════════════════════════════════════════
// COMMENTS PANEL — no borders, no shadows
// ═══════════════════════════════════════════════════════════════
export function CommentsPanel({ videoId }: { videoId: string }) {
    const [comments, setComments] = useState<any[]>([]);
    const [newComment, setNewComment] = useState("");
    const [rating, setRating] = useState(5);
    const [commentType, setCommentType] = useState("general");
    const [submitting, setSubmitting] = useState(false);
    const [loading, setLoading] = useState(true);
    const session = useSession();
    const user = session?.user || null;

    const fetchComments = useCallback(async () => {
        setLoading(true);
        const { data } = await supabase
            .from("user_comments")
            .select(`*, profiles:user_id (username, name, avatar_url)`)
            .eq("video_id", videoId)
            .order("created_at", { ascending: false });
        if (data) setComments(data);
        setLoading(false);
    }, [videoId]);

    useEffect(() => {
        if (videoId) fetchComments();
    }, [videoId, fetchComments]);

    const submitComment = async () => {
        if (!user || !newComment.trim()) return;
        setSubmitting(true);
        try {
            const { error } = await supabase.from("user_comments").insert({
                user_id: user.id,
                video_id: videoId,
                comment_text: newComment,
                comment_type: commentType,
                rating,
            });
            if (!error) {
                setNewComment("");
                fetchComments();
            }
        } catch (err) {
            console.error("Error submitting comment:", err);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="mt-5">
            <h2 className="text-sm font-bold text-gh-l-text dark:text-gh-text mb-3">
                {comments.length} {comments.length === 1 ? "Comment" : "Comments"}
            </h2>

            {user ? (
                <div className="mb-5 p-3 rounded-xl bg-gh-l-card dark:bg-gh-card">
                    <div className="flex items-start gap-2.5">
                        <Avatar className="h-8 w-8 shrink-0">
                            <AvatarImage src={user.user_metadata?.avatar_url} />
                            <AvatarFallback className="text-xs">
                                {(user.email?.[0] || "U").toUpperCase()}
                            </AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0 space-y-2">
                            <Textarea
                                placeholder="Add a comment…"
                                value={newComment}
                                onChange={(e) => setNewComment(e.target.value)}
                                rows={2}
                                className="border-0 bg-gh-l-hover/70 dark:bg-gh-hover/70 rounded-lg text-sm resize-none"
                            />
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <div className="flex items-center gap-0.5">
                                        {[1, 2, 3, 4, 5].map((r) => (
                                            <button
                                                key={r}
                                                onClick={() => setRating(r)}
                                                className={`text-base leading-none transition-colors ${r <= rating
                                                    ? "text-yellow-500"
                                                    : "text-gh-l-muted dark:text-gh-muted"
                                                    }`}
                                            >
                                                ★
                                            </button>
                                        ))}
                                    </div>
                                    <Select value={commentType} onValueChange={setCommentType}>
                                        <SelectTrigger className="h-8 w-[150px] text-xs border-0 bg-gh-l-hover/60 dark:bg-gh-hover/60">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="general">General</SelectItem>
                                            <SelectItem value="bug">Bug Report</SelectItem>
                                            <SelectItem value="feature">Feature Request</SelectItem>
                                            <SelectItem value="video_feedback">Video Feedback</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <Button
                                    size="sm"
                                    onClick={submitComment}
                                    disabled={submitting || !newComment.trim()}
                                    className="h-8 gap-1.5 text-xs"
                                >
                                    <Send className="h-3 w-3" />
                                    {submitting ? "Posting…" : "Post"}
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            ) : (
                <p className="text-xs text-gh-l-muted dark:text-gh-muted mb-5">
                    Sign in to join the conversation.
                </p>
            )}

            {loading ? (
                <div className="space-y-3 animate-pulse">
                    {[1, 2, 3].map((i) => (
                        <div key={i} className="flex gap-2.5">
                            <div className="h-8 w-8 rounded-full bg-gh-l-hover dark:bg-gh-hover shrink-0" />
                            <div className="flex-1 space-y-1.5">
                                <div className="h-3 w-24 bg-gh-l-hover dark:bg-gh-hover rounded" />
                                <div className="h-3 w-full bg-gh-l-hover dark:bg-gh-hover rounded" />
                                <div className="h-3 w-3/4 bg-gh-l-hover dark:bg-gh-hover rounded" />
                            </div>
                        </div>
                    ))}
                </div>
            ) : comments.length === 0 ? (
                <p className="text-xs text-gh-l-muted dark:text-gh-muted py-4">
                    No comments yet. Be the first.
                </p>
            ) : (
                <div className="space-y-3">
                    {comments.map((comment) => (
                        <div key={comment.id} className="flex gap-2.5">
                            <Avatar className="h-8 w-8 shrink-0">
                                <AvatarImage src={comment.profiles?.avatar_url} />
                                <AvatarFallback className="text-xs">
                                    {comment.profiles?.username?.[0]?.toUpperCase() || "U"}
                                </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-xs font-semibold text-gh-l-text dark:text-gh-text">
                                        {comment.profiles?.username || "Anonymous"}
                                    </span>
                                    <span className="text-[10px] text-gh-l-muted dark:text-gh-muted">
                                        · {new Date(comment.created_at).toLocaleDateString()}
                                    </span>
                                    {comment.comment_type && comment.comment_type !== "general" && (
                                        <Badge variant="outline" className="text-[9px] h-4 px-1.5 border-0 bg-gh-l-hover dark:bg-gh-hover">
                                            {comment.comment_type}
                                        </Badge>
                                    )}
                                    {comment.rating && (
                                        <span className="text-[10px] text-yellow-500">
                                            {"★".repeat(comment.rating)}
                                            {"☆".repeat(5 - comment.rating)}
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs text-gh-l-text/90 dark:text-gh-text/90 mt-1 leading-relaxed whitespace-pre-wrap">
                                    {comment.comment_text}
                                </p>
                                {comment.admin_response && (
                                    <div className="mt-2 p-2 rounded-md bg-gh-l-hover/60 dark:bg-gh-hover/60 border-l-2 border-blue-500">
                                        <p className="text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider mb-0.5">
                                            Medrae Team
                                        </p>
                                        <p className="text-xs text-gh-l-text/90 dark:text-gh-text/90">
                                            {comment.admin_response}
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

// ═══════════════════════════════════════════════════════════════
// VIDEO CARD — hover-preview, no borders, no shadows
// ═══════════════════════════════════════════════════════════════
interface VideoCardProps {
    video: Video;
    activeTab: string;
    currentUserId?: string;
    onSelect: (video: Video) => void;
    onLike: (id: string) => void;
    onDelete: (video: Video) => void;
    onPlay?: (video: Video) => void;
    priority?: boolean;
}

export function VideoCard({
    video,
    activeTab,
    currentUserId,
    onSelect,
    onLike,
    onDelete,
    onPlay,
    priority = false,
}: VideoCardProps) {
    const [hovered, setHovered] = useState(false);
    const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const handleMouseEnter = () => {
        if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
        hoverTimerRef.current = setTimeout(() => {
            setHovered(true);
            prefetchCommentsCount(video.id);
        }, 250);
    };

    const handleMouseLeave = () => {
        if (hoverTimerRef.current) {
            clearTimeout(hoverTimerRef.current);
            hoverTimerRef.current = null;
        }
        setHovered(false);
    };

    useEffect(() => {
        return () => {
            if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
        };
    }, []);

    return (
        <Card
            onClick={() => onSelect(video)}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            className="group cursor-pointer transition-colors border-0 rounded-xl shadow-none bg-gh-l-card dark:bg-gh-card"
        >
            <div className="relative">
                <div className="relative w-full aspect-video overflow-hidden rounded-t-xl bg-gh-l-hover dark:bg-gh-hover">
                    {hovered ? (
                        <VideoPlayer video={video} autoPlay muted />
                    ) : (
                        <VideoThumbnail video={video} priority={priority} />
                    )}
                </div>

                {!hovered && (
                    <div className="absolute inset-0 bg-black/10 opacity-0 group-hover:opacity-100 transition-opacity rounded-t-xl flex items-center justify-center pointer-events-none">
                        <Button
                            size="lg"
                            className="rounded-full w-14 h-14 pointer-events-auto shadow-none border-0"
                            onClick={(e) => {
                                e.stopPropagation();
                                onPlay?.(video);
                                onSelect(video);
                            }}
                        >
                            <Play className="h-5 w-5" />
                        </Button>
                    </div>
                )}

                <Badge className="absolute bottom-2 right-2 bg-black/70 text-white text-[10px] pointer-events-none border-0">
                    {video.duration || "00:00"}
                </Badge>
                <Badge className="absolute top-2 left-2 bg-black/70 text-white text-[9px] pointer-events-none border-0">
                    {video.embed_type === "youtube"
                        ? "YouTube"
                        : video.embed_type === "vimeo"
                            ? "Vimeo"
                            : video.embed_type === "direct"
                                ? "Direct"
                                : "Video"}
                </Badge>
                {video.is_watched && activeTab === "all" && (
                    <Badge className="absolute top-2 right-2 bg-green-600 text-white text-[9px] pointer-events-none border-0">
                        Watched ✓
                    </Badge>
                )}
            </div>

            <CardHeader className="pb-1.5 px-3 pt-2.5">
                <CardTitle className="text-sm sm:line-clamp-2 group-hover:text-primary transition-colors text-gh-l-text dark:text-gh-text">
                    {video.title}
                </CardTitle>
                <div className="flex items-center gap-1.5 mt-1">
                    <Avatar className="h-5 w-5">
                        <AvatarImage
                            src={video.uploader_avatar || "/placeholder.svg"}
                            className="object-cover"
                        />
                        <AvatarFallback className="flex items-center justify-center text-[8px]">
                            {video.uploader?.[0]?.toUpperCase() || "👤"}
                        </AvatarFallback>
                    </Avatar>
                    <span className="text-[11px] text-gh-l-muted dark:text-gh-muted truncate">
                        {video.uploader}
                    </span>
                </div>
            </CardHeader>

            <CardContent className="px-3 pt-0 pb-3">
                <div className="flex items-center gap-1 text-[10px] text-gh-l-muted dark:text-gh-muted mb-1.5">
                    <Clock className="h-2.5 w-2.5" /> {formatDate(video.created_at)}
                </div>
                <CardDescription className="line-clamp-3 sm:line-clamp-2 text-xs mb-2 text-gh-l-muted dark:text-gh-muted">
                    {video.description}
                </CardDescription>
                <div className="flex flex-wrap gap-1 mb-2.5">
                    {video.tags?.slice(0, 3).map((tag) => (
                        <Badge
                            key={tag}
                            variant="secondary"
                            className="text-[9px] border-0 bg-gh-l-hover dark:bg-gh-hover text-gh-l-text/80 dark:text-gh-text/80"
                        >
                            {tag}
                        </Badge>
                    ))}
                </div>
                <div className="flex items-center justify-between text-[11px] text-gh-l-muted dark:text-gh-muted">
                    <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1">
                            <Eye className="h-3 w-3" /> {formatViews(video.views_count)}
                        </span>
                        <button
                            onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                onLike(video.id);
                            }}
                            className="inline-flex items-center gap-1 hover:text-rose-500 transition-colors"
                        >
                            <Heart
                                className="h-3 w-3 transition-transform active:scale-90"
                                fill={video.liked_by_me ? "currentColor" : "none"}
                                stroke="currentColor"
                                color={video.liked_by_me ? "#e11d48" : undefined}
                            />
                            {video.likes_count}
                        </button>
                    </div>
                    {currentUserId === video.uploaded_by && (
                        <Button
                            onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                onDelete(video);
                            }}
                            variant="ghost"
                            className="p-1 rounded-full hover:bg-red-200 dark:hover:bg-red-700 active:scale-95 transition h-auto shadow-none border-0"
                        >
                            <Trash2 className="w-3 h-3" />
                        </Button>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}