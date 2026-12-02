// src/features/medtube/MedTubeList.tsx
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Search, RefreshCw, Loader2 } from "lucide-react";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { VIDEO_GRID_CLASS, CATEGORIES } from "./constants";
import { VideoCard } from "./MedTubePlayer";
import { VideoGridSkeleton } from "./MedTubeSkeleton";
import type { Video } from "./types";

interface UploadDraft {
    title: string;
    description: string;
    tags: string;
    category: string;
    videoUrl: string;
}

interface MedTubeListProps {
    videos: Video[];
    filteredVideos: Video[];
    loading: boolean;
    loadingMore: boolean;
    hasMore: boolean;
    totalCount: number;
    activeTab: string;
    currentUserId?: string;
    searchTerm: string;
    onSearchChange: (term: string) => void;
    showUploadForm: boolean;
    uploadDraft: UploadDraft;
    setUploadDraft: React.Dispatch<React.SetStateAction<UploadDraft>>;
    uploading: boolean;
    urlError: string;
    onUpload: () => void;
    loadMoreRef: React.Ref<HTMLDivElement>;
    onLoadMore: () => void;
    onSelectVideo: (v: Video) => void;
    onLike: (id: string) => void;
    onDelete: (v: Video) => void;
    onPlay: (v: Video) => void;
    onRequestReset: () => void;
    mainRef?: React.MutableRefObject<HTMLElement | null>;
}

export function MedTubeList({
    videos,
    filteredVideos,
    loading,
    loadingMore,
    hasMore,
    activeTab,
    currentUserId,
    searchTerm,
    onSearchChange,
    showUploadForm,
    uploadDraft,
    setUploadDraft,
    uploading,
    urlError,
    onUpload,
    loadMoreRef,
    onLoadMore,
    onSelectVideo,
    onLike,
    onDelete,
    onPlay,
    onRequestReset,
    mainRef,
}: MedTubeListProps) {
    const isFirstLoad = loading && videos.length === 0;


    return (
        <main
            ref={mainRef}
            className="flex-1 min-w-0 min-h-0 overflow-y-auto custom-scrollbar"
        >
            <div className="w-full px-3 md:px-5 lg:px-6 py-3 md:py-5 space-y-4">
                {/* Upload form — no border, no shadow */}
                {showUploadForm && (
                    <div className="space-y-3 md:space-y-4 rounded-xl p-4 md:p-5 bg-gh-l-card dark:bg-gh-card">
                        <div>
                            <Input
                                placeholder="Video URL (YouTube, Vimeo, or direct MP4 link)"
                                value={uploadDraft.videoUrl}
                                onChange={(e) =>
                                    setUploadDraft((d) => ({ ...d, videoUrl: e.target.value }))
                                }
                                className="rounded-lg md:rounded-xl border-0 bg-gh-l-hover/60 dark:bg-gh-hover/40"
                            />
                            {urlError && (
                                <p className="text-red-500 text-xs md:text-sm mt-1">{urlError}</p>
                            )}
                            <p className="text-[10px] md:text-xs text-gh-l-muted dark:text-gh-muted mt-1">
                                Supported: YouTube, Vimeo, direct video links (.mp4, .webm, etc.)
                            </p>
                        </div>
                        <Input
                            placeholder="Video Title"
                            value={uploadDraft.title}
                            onChange={(e) => setUploadDraft((d) => ({ ...d, title: e.target.value }))}
                            className="rounded-lg md:rounded-xl border-0 bg-gh-l-hover/60 dark:bg-gh-hover/40"
                        />
                        <Textarea
                            placeholder="Description"
                            value={uploadDraft.description}
                            onChange={(e) =>
                                setUploadDraft((d) => ({ ...d, description: e.target.value }))
                            }
                            className="rounded-lg md:rounded-xl border-0 bg-gh-l-hover/60 dark:bg-gh-hover/40"
                        />
                        <Input
                            placeholder="Tags (comma separated)"
                            value={uploadDraft.tags}
                            onChange={(e) => setUploadDraft((d) => ({ ...d, tags: e.target.value }))}
                            className="rounded-lg md:rounded-xl border-0 bg-gh-l-hover/60 dark:bg-gh-hover/40"
                        />
                        <Select
                            value={uploadDraft.category}
                            onValueChange={(v) => setUploadDraft((d) => ({ ...d, category: v }))}
                        >
                            <SelectTrigger className="w-full rounded-lg md:rounded-xl border-0 bg-gh-l-hover/60 dark:bg-gh-hover/40">
                                <SelectValue placeholder="Select category" />
                            </SelectTrigger>
                            <SelectContent>
                                {CATEGORIES.filter(
                                    (cat) => !["trending", "recent", "mine"].includes(cat.id)
                                ).map((cat) => (
                                    <SelectItem key={cat.id} value={cat.id}>
                                        {cat.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Button onClick={onUpload} disabled={uploading} className="w-full md:w-auto">
                            {uploading ? "Adding Video..." : "Add Video"}
                        </Button>
                    </div>
                )}

                {/* Search */}
                <div className="relative">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-gh-l-muted dark:text-gh-muted" />
                    <Input
                        placeholder="Search videos..."
                        value={searchTerm}
                        onChange={(e) => onSearchChange(e.target.value)}
                        className="pl-10 rounded-xl border-0 bg-gh-l-hover/70 dark:bg-gh-hover/40 h-10"
                    />
                </div>

                {/* Content */}
                {isFirstLoad ? (
                    <VideoGridSkeleton />
                ) : filteredVideos.length === 0 && !loading ? (
                    <div className="text-center py-12 px-2">
                        <p className="text-gh-l-muted dark:text-gh-muted mb-4">
                            {activeTab === "all"
                                ? "You've watched all videos! Click 'Reset Watch History' to see them again."
                                : `No videos found in ${CATEGORIES.find((c) => c.id === activeTab)?.name || activeTab
                                }`}
                        </p>
                        {activeTab === "all" && (
                            <Button
                                onClick={onRequestReset}
                                variant="outline"
                                className="border-0 bg-gh-l-hover/70 dark:bg-gh-hover/40"
                            >
                                <RefreshCw className="h-4 w-4 mr-2" /> Reset Watch History
                            </Button>
                        )}
                    </div>
                ) : (
                    <div>
                        <div className={VIDEO_GRID_CLASS}>
                            {filteredVideos.map((video, index) => (
                                <VideoCard
                                    key={video.id}
                                    video={video}
                                    activeTab={activeTab}
                                    currentUserId={currentUserId}
                                    onSelect={onSelectVideo}
                                    onLike={onLike}
                                    onDelete={onDelete}
                                    onPlay={onPlay}
                                    priority={index < 3}
                                />
                            ))}
                        </div>

                        {hasMore && filteredVideos.length > 0 && (
                            <div ref={loadMoreRef} className="flex justify-center py-6 md:py-8">
                                {loadingMore ? (
                                    <div className="flex items-center gap-2 text-gh-l-muted dark:text-gh-muted text-xs">
                                        <Loader2 className="h-4 w-4 animate-spin" /> Loading more videos...
                                    </div>
                                ) : (
                                    <Button
                                        variant="outline"
                                        onClick={onLoadMore}
                                        className="gap-2 text-xs border-0 bg-gh-l-hover/70 dark:bg-gh-hover/40"
                                    >
                                        <Loader2 className="h-3 w-3" /> Load More
                                    </Button>
                                )}
                            </div>
                        )}

                        {!hasMore && videos.length > 0 && (
                            <div className="text-center py-4 text-gh-l-muted dark:text-gh-muted text-xs">
                                You've reached the end of the list 🎉
                            </div>
                        )}
                    </div>
                )}
            </div>
        </main>
    );
}