// src/features/medtube/useMedTubeActions.ts
import { useCallback, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { parseVideoSource } from "./videoSource";
import type { Video } from "./types";

interface UseActionsOptions {
    user: any;
    videos: Video[];
    setVideos: React.Dispatch<React.SetStateAction<Video[]>>;
    reload: (reset?: boolean, forceRefresh?: boolean) => Promise<void>;
    clearCache: () => void;
    activeTab: string;
}

interface UploadDraft {
    title: string;
    description: string;
    tags: string;
    category: string;
    videoUrl: string;
}

interface UseActionsReturn {
    // like
    handleLikeToggle: (videoId: string) => Promise<void>;
    // view
    recordView: (videoId: string) => Promise<void>;
    // delete
    handleDeleteVideo: (video: Video) => Promise<void>;
    // upload
    uploading: boolean;
    urlError: string;
    uploadDraft: UploadDraft;
    setUploadDraft: React.Dispatch<React.SetStateAction<UploadDraft>>;
    handleUpload: () => Promise<boolean>; // returns true on success
    resetUploadDraft: () => void;
    // sync
    syncing: boolean;
    triggerVideoSync: () => Promise<void>;
}

const EMPTY_DRAFT: UploadDraft = {
    title: "",
    description: "",
    tags: "",
    category: "",
    videoUrl: "",
};

export function useMedTubeActions({
    user,
    videos,
    setVideos,
    reload,
    clearCache,
    activeTab,
}: UseActionsOptions): UseActionsReturn {
    const likingRef = useRef(new Set<string>());
    const viewingRef = useRef(new Set<string>());

    const [uploading, setUploading] = useState(false);
    const [urlError, setUrlError] = useState("");
    const [uploadDraft, setUploadDraft] = useState<UploadDraft>(EMPTY_DRAFT);
    const [syncing, setSyncing] = useState(false);

    // ── like toggle ──────────────────────────────────────────────
    const handleLikeToggle = useCallback(
        async (videoId: string) => {
            if (!user) {
                alert("Login to like");
                return;
            }
            if (likingRef.current.has(videoId)) return;
            likingRef.current.add(videoId);

            const video = videos.find((v) => v.id === videoId);
            if (!video) {
                likingRef.current.delete(videoId);
                return;
            }

            const wasLiked = video.liked_by_me;
            const oldCount = video.likes_count;

            // optimistic
            setVideos((prev) =>
                prev.map((v) =>
                    v.id === videoId
                        ? {
                            ...v,
                            liked_by_me: !wasLiked,
                            likes_count: wasLiked ? v.likes_count - 1 : v.likes_count + 1,
                        }
                        : v
                )
            );

            try {
                if (wasLiked) {
                    const { error } = await supabase
                        .from("medtube_video_likes")
                        .delete()
                        .eq("video_id", videoId)
                        .eq("user_id", user.id);
                    if (error) throw error;
                } else {
                    const { error } = await supabase
                        .from("medtube_video_likes")
                        .upsert(
                            { video_id: videoId, user_id: user.id },
                            { onConflict: "video_id, user_id", ignoreDuplicates: true }
                        );
                    if (error) throw error;
                }
            } catch (err) {
                console.error("Error toggling like:", err);
                // rollback
                setVideos((prev) =>
                    prev.map((v) =>
                        v.id === videoId
                            ? { ...v, liked_by_me: wasLiked, likes_count: oldCount }
                            : v
                    )
                );
                alert("Failed to update like. Please try again.");
            } finally {
                likingRef.current.delete(videoId);
            }
        },
        [user, videos, setVideos]
    );

    // ── view tracking ────────────────────────────────────────────
    const recordView = useCallback(
        async (videoId: string) => {
            if (!user || !videoId) return;
            if (viewingRef.current.has(videoId)) return;
            viewingRef.current.add(videoId);

            try {
                const { data: existing } = await supabase
                    .from("medtube_video_views")
                    .select("id")
                    .eq("video_id", videoId)
                    .eq("user_id", user.id)
                    .single();

                if (!existing) {
                    setVideos((prev) =>
                        prev.map((v) =>
                            v.id === videoId ? { ...v, views_count: (v.views_count || 0) + 1 } : v
                        )
                    );
                    const { error } = await supabase
                        .from("medtube_video_views")
                        .upsert(
                            { video_id: videoId, user_id: user.id },
                            { onConflict: "video_id, user_id", ignoreDuplicates: true }
                        );
                    if (error) {
                        setVideos((prev) =>
                            prev.map((v) =>
                                v.id === videoId
                                    ? { ...v, views_count: (v.views_count || 0) - 1 }
                                    : v
                            )
                        );
                    }
                }
            } catch (err) {
                console.error("Error in recordView:", err);
            } finally {
                viewingRef.current.delete(videoId);
            }
        },
        [user, setVideos]
    );

    // ── delete ───────────────────────────────────────────────────
    const handleDeleteVideo = useCallback(
        async (video: Video) => {
            if (!user || user.id !== video.uploaded_by) {
                alert("You can only delete your own videos.");
                return;
            }
            if (!window.confirm("Are you sure you want to delete this video? This action cannot be undone.")) {
                return;
            }
            try {
                const { error } = await supabase
                    .from("medtube_videos")
                    .delete()
                    .eq("id", video.id);
                if (error) throw error;
                setVideos((prev) => prev.filter((v) => v.id !== video.id));
                clearCache();
                alert("Video deleted successfully.");
            } catch (err) {
                console.error("Delete error:", err);
                alert("An error occurred while deleting the video.");
            }
        },
        [user, setVideos, clearCache]
    );

    // ── upload ───────────────────────────────────────────────────
    const resetUploadDraft = useCallback(() => {
        setUploadDraft(EMPTY_DRAFT);
        setUrlError("");
    }, []);

    const handleUpload = useCallback(async (): Promise<boolean> => {
        if (!uploadDraft.videoUrl || !uploadDraft.title || !user || !uploadDraft.category) {
            alert("Please fill in all fields and provide a video URL");
            return false;
        }
        const parsed = parseVideoSource(uploadDraft.videoUrl);
        if (!parsed.embed_url) {
            setUrlError("Invalid video URL. Please enter a valid YouTube, Vimeo, or direct video link.");
            return false;
        }
        setUrlError("");
        setUploading(true);
        try {
            const insertData = {
                title: uploadDraft.title || "Untitled Video",
                description: uploadDraft.description || null,
                uploaded_by: user.id,
                tags: uploadDraft.tags
                    .split(",")
                    .map((t) => t.trim())
                    .filter((t) => t),
                duration: "00:00",
                is_visible: true,
                category: uploadDraft.category,
                embed_type: parsed.embed_type,
                embed_id: parsed.embed_id,
                embed_url: parsed.embed_url,
                video_url: uploadDraft.videoUrl,
            };
            const { error } = await supabase.from("medtube_videos").insert(insertData);
            if (error) throw error;
            alert("Video added successfully!");
            resetUploadDraft();
            clearCache();
            await reload(true, true);
            return true;
        } catch (err: any) {
            console.error("Upload error:", err);
            alert(`Failed to add video: ${err.message || "Unknown error"}`);
            return false;
        } finally {
            setUploading(false);
        }
    }, [uploadDraft, user, reload, clearCache, resetUploadDraft]);

    // ── sync ─────────────────────────────────────────────────────
    const triggerVideoSync = useCallback(async () => {
        if (!user) {
            alert("Please log in to sync videos.");
            return;
        }
        setSyncing(true);
        try {
            const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
            const response = await fetch(`${supabaseUrl}/functions/v1/sync-youtube-videos`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
            });
            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || "Failed to sync videos");
            }
            const data = await response.json();
            if (data.success) {
                alert(
                    `Sync completed! Inserted ${data.inserted} new videos, skipped ${data.skipped} existing videos.`
                );
                clearCache();
                await reload(true, true);
            } else {
                throw new Error(data.error || "Sync failed");
            }
        } catch (err: any) {
            console.error("Error syncing videos:", err);
            alert(`Failed to sync videos: ${err.message || "Unknown error"}`);
        } finally {
            setSyncing(false);
        }
    }, [user, reload, clearCache]);

    return {
        handleLikeToggle,
        recordView,
        handleDeleteVideo,
        uploading,
        urlError,
        uploadDraft,
        setUploadDraft,
        handleUpload,
        resetUploadDraft,
        syncing,
        triggerVideoSync,
    };
}