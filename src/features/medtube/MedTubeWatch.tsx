// src/features/medtube/MedTubeWatch.tsx
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Heart, Loader2 } from "lucide-react";
import { VideoPlayer, CommentsPanel } from "./MedTubePlayer";
import { formatViews, formatDate } from "./constants";
import type { Video } from "./types";

interface MedTubeWatchProps {
    video: Video;
    relatedVideos: Video[];
    onSelectVideo: (v: Video) => void;
    onLike: (id: string) => void;
    loadMoreRef?: React.Ref<HTMLDivElement>;
    loadingMore?: boolean;
    hasMore?: boolean;
    onLoadMore?: () => void;
}

export function MedTubeWatch({
    video,
    relatedVideos,
    onSelectVideo,
    onLike,
    loadMoreRef,
    loadingMore,
    hasMore,
    onLoadMore,
}: MedTubeWatchProps) {
    return (
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
            <div className="w-full px-3 md:px-5 lg:px-6 py-3 md:py-5">
                <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-4 lg:gap-6">
                    <div className="min-w-0">
                        <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black">
                            <VideoPlayer video={video} autoPlay={true} />
                        </div>

                        <h1 className="mt-3 text-base md:text-lg font-bold text-gh-l-text dark:text-gh-text leading-snug line-clamp-2">
                            {video.title}
                        </h1>

                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gh-l-muted dark:text-gh-muted">
                            <span>{formatViews(video.views_count)} views</span>
                            <span aria-hidden>·</span>
                            <span>{formatDate(video.created_at)}</span>
                            {video.tags && video.tags.length > 0 && (
                                <>
                                    <span aria-hidden>·</span>
                                    <span className="truncate">{video.tags.slice(0, 3).join(", ")}</span>
                                </>
                            )}
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2 flex-wrap pb-3">
                            <div className="flex items-center gap-2 min-w-0">
                                <Avatar className="h-9 w-9 shrink-0">
                                    <AvatarImage
                                        src={video.uploader_avatar || "/placeholder.svg"}
                                        className="object-cover"
                                    />
                                    <AvatarFallback className="text-xs">
                                        {video.uploader?.[0]?.toUpperCase() || "👤"}
                                    </AvatarFallback>
                                </Avatar>
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-gh-l-text dark:text-gh-text truncate">
                                        {video.uploader}
                                    </p>
                                    <p className="text-[10px] text-gh-l-muted dark:text-gh-muted">Uploader</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <Button
                                    variant={video.liked_by_me ? "default" : "outline"}
                                    size="sm"
                                    onClick={() => onLike(video.id)}
                                    className="h-9 gap-1.5 text-xs border-0 shadow-none"
                                >
                                    <Heart
                                        className="h-3.5 w-3.5"
                                        fill={video.liked_by_me ? "currentColor" : "none"}
                                    />
                                    {video.liked_by_me ? "Liked" : "Like"}
                                    {video.likes_count > 0 && (
                                        <span className="tabular-nums">{video.likes_count}</span>
                                    )}
                                </Button>
                            </div>
                        </div>

                        {video.description && (
                            <div className="mt-3 p-3 rounded-xl bg-gh-l-card dark:bg-gh-card">
                                <p className="text-xs text-gh-l-text/85 dark:text-gh-text/85 whitespace-pre-wrap leading-relaxed">
                                    {video.description}
                                </p>
                            </div>
                        )}

                        <CommentsPanel videoId={video.id} />
                    </div>

                    <aside className="min-w-0 lg:sticky lg:top-0 lg:self-start">
                        <h2 className="text-xs uppercase tracking-widest text-gh-l-muted dark:text-gh-muted mb-2">
                            Up next
                        </h2>
                        {relatedVideos.length === 0 ? (
                            <p className="text-xs text-gh-l-muted dark:text-gh-muted py-4">
                                No related videos.
                            </p>
                        ) : (
                            <>
                                <div className="space-y-2">
                                    {relatedVideos.map((v) => (
                                        <button
                                            key={v.id}
                                            onClick={() => onSelectVideo(v)}
                                            className="w-full flex gap-2.5 p-1.5 rounded-lg hover:bg-gh-l-hover dark:hover:bg-gh-hover transition-colors text-left"
                                        >
                                            <div className="relative shrink-0 w-32 md:w-36 aspect-video rounded-md overflow-hidden bg-gh-l-hover dark:bg-gh-hover">
                                                <VideoPlayer video={v} />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="text-xs font-semibold text-gh-l-text dark:text-gh-text leading-snug line-clamp-2">
                                                    {v.title}
                                                </p>
                                                <p className="text-[10px] text-gh-l-muted dark:text-gh-muted mt-0.5 truncate">
                                                    {v.uploader}
                                                </p>
                                                <p className="text-[10px] text-gh-l-muted dark:text-gh-muted truncate">
                                                    {formatViews(v.views_count)} views · {formatDate(v.created_at)}
                                                </p>
                                            </div>
                                        </button>
                                    ))}
                                </div>
                                {hasMore && (
                                    <div ref={loadMoreRef} className="flex justify-center py-4">
                                        {loadingMore ? (
                                            <div className="flex items-center gap-2 text-gh-l-muted dark:text-gh-muted text-xs">
                                                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading more…
                                            </div>
                                        ) : onLoadMore ? (
                                            <Button
                                                variant="outline"
                                                onClick={onLoadMore}
                                                className="text-xs border-0 shadow-none bg-gh-l-hover/60 dark:bg-gh-hover/60"
                                            >
                                                Load more
                                            </Button>
                                        ) : null}
                                    </div>
                                )}
                                {!hasMore && (
                                    <p className="text-[10px] text-gh-l-muted dark:text-gh-muted text-center py-4">
                                        That's all for now.
                                    </p>
                                )}
                            </>
                        )}
                    </aside>
                </div>
            </div>
        </div>
    );
}