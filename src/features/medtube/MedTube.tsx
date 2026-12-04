// src/features/medtube/MedTube.tsx
"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useInView } from "react-intersection-observer";
import { useNavigate } from "react-router-dom";
import { useMedTubeVideos } from "./useMedTubeVideos";
import { useMedTubeActions } from "./useMedTubeActions";
import { MedTubeShell, MedTubeWelcome } from "./MedTubeShell";
import { MedTubeList } from "./MedTubeList";
import { MedTubeWatch } from "./MedTubeWatch";
import { MedTubeSkeleton } from "./MedTubeSkeleton";
import { useUserRole } from "@/context/UserRoleContext";
import { dashboardUrlFor } from "@/lib/dashboard";
import type { Video } from "./types";
import { useConnectivity } from "@/context/ConnectivityContext";
export function MedTube() {
    const navigate = useNavigate();

    // ── role from your app's canonical source ────────────────────
    const { role } = useUserRole();
    const { isOnline } = useConnectivity();
    // ── UI-local state ───────────────────────────────────────────
    const [activeTab, setActiveTab] = useState("trending");
    const [searchTerm, setSearchTerm] = useState("");
    const [showUploadForm, setShowUploadForm] = useState(false);
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [showResetConfirm, setShowResetConfirm] = useState(false);
    const [watchingVideo, setWatchingVideo] = useState<Video | null>(null);

    // ── scroll restoration ───────────────────────────────────────
    const gridScrollRef = useRef<number>(0);
    const mainRef = useRef<HTMLElement | null>(null);

    // ── data ─────────────────────────────────────────────────────
    const {
        videos,
        filteredVideos,
        loading,
        loadingMore,
        hasMore,
        page,
        totalCount,
        user,
        authReady,
        loadVideos,
        setVideos,
        markVideoAsWatched,
        resetWatchHistory,
        clearCache,
    } = useMedTubeVideos({ activeTab, searchTerm });

    // ── actions ──────────────────────────────────────────────────
    const {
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
    } = useMedTubeActions({
        user,
        videos,
        setVideos,
        reload: loadVideos,
        clearCache,
        activeTab,
    });

    // ── infinite scroll ──────────────────────────────────────────
    const { ref: loadMoreRef, inView } = useInView({
        threshold: 0.1,
        rootMargin: "600px",
    });

    useEffect(() => {
        if (inView && !loading && !loadingMore && hasMore && videos.length > 0) {
            loadVideos(page, false);
        }
    }, [inView, loading, loadingMore, hasMore, page, loadVideos, videos.length]);

    // ── restore scroll when returning from watch ────────────────
    useEffect(() => {
        if (!watchingVideo && mainRef.current) {
            requestAnimationFrame(() => {
                if (mainRef.current) {
                    mainRef.current.scrollTop = gridScrollRef.current;
                }
            });
        }
    }, [watchingVideo]);

    // ── handlers ─────────────────────────────────────────────────
    const handleSelectVideo = useCallback(
        (v: Video) => {
            if (mainRef.current) {
                gridScrollRef.current = mainRef.current.scrollTop;
            }
            setWatchingVideo(v);
            recordView(v.id);
        },
        [recordView]
    );

    const handleBack = useCallback(() => {
        // Watching → return to grid (inside MedTube)
        if (watchingVideo) {
            if (activeTab === "all" && !watchingVideo.is_watched) {
                markVideoAsWatched(watchingVideo.id);
            }
            setWatchingVideo(null);
            return;
        }
        // On grid → go to role-specific dashboard (same logic as WorkbenchLayout)
        navigate(dashboardUrlFor(role), { replace: true });
    }, [watchingVideo, activeTab, markVideoAsWatched, role, navigate]);

    const handleSelectCategory = useCallback((id: string) => {
        setActiveTab(id);
        setDrawerOpen(false);
        gridScrollRef.current = 0;
        if (mainRef.current) mainRef.current.scrollTop = 0;
    }, []);

    const handleUploadAndClose = useCallback(async () => {
        const ok = await handleUpload();
        if (ok) setShowUploadForm(false);
    }, [handleUpload]);

    const handleResetConfirm = useCallback(async () => {
        await resetWatchHistory();
        setShowResetConfirm(false);
    }, [resetWatchHistory]);

    // ── gated renders ────────────────────────────────────────────
    // ── gated renders ────────────────────────────────────────────
    if (!authReady) return <MedTubeSkeleton />;

    // Offline → show the offline Lottie welcome (MedTubeWelcome handles this internally)
    if (!isOnline) return <MedTubeWelcome />;

    if (!user) return <MedTubeWelcome />;
    return (
        <MedTubeShell
            watchingVideo={watchingVideo}
            drawerOpen={drawerOpen}
            onOpenDrawer={() => setDrawerOpen(true)}
            onCloseDrawer={() => setDrawerOpen(false)}
            onBack={handleBack}
            totalCount={totalCount}
            syncing={syncing}
            onSync={triggerVideoSync}
            showUploadForm={showUploadForm}
            onToggleUpload={() => {
                setShowUploadForm((v) => !v);
                if (showUploadForm) resetUploadDraft();
            }}
            activeTab={activeTab}
            onSelectCategory={handleSelectCategory}
            onResetClick={() => setShowResetConfirm(true)}
            resetDialogOpen={showResetConfirm}
            onResetDialogChange={setShowResetConfirm}
            onResetConfirm={handleResetConfirm}
        >
            {watchingVideo ? (
                <MedTubeWatch
                    video={watchingVideo}
                    relatedVideos={filteredVideos.filter((v) => v.id !== watchingVideo.id)}
                    onSelectVideo={handleSelectVideo}
                    onLike={handleLikeToggle}
                    loadMoreRef={loadMoreRef}
                    loadingMore={loadingMore}
                    hasMore={hasMore}
                    onLoadMore={() => loadVideos(page, false)}
                />
            ) : (
                <MedTubeList
                    videos={videos}
                    filteredVideos={filteredVideos}
                    loading={loading}
                    loadingMore={loadingMore}
                    hasMore={hasMore}
                    totalCount={totalCount}
                    activeTab={activeTab}
                    currentUserId={user.id}
                    searchTerm={searchTerm}
                    onSearchChange={setSearchTerm}
                    showUploadForm={showUploadForm}
                    uploadDraft={uploadDraft}
                    setUploadDraft={setUploadDraft}
                    uploading={uploading}
                    urlError={urlError}
                    onUpload={handleUploadAndClose}
                    loadMoreRef={loadMoreRef}
                    onLoadMore={() => loadVideos(page, false)}
                    onSelectVideo={handleSelectVideo}
                    onLike={handleLikeToggle}
                    onDelete={handleDeleteVideo}
                    onPlay={(v) => {
                        recordView(v.id);
                        if (activeTab === "all" && !v.is_watched) {
                            markVideoAsWatched(v.id);
                        }
                    }}
                    onRequestReset={() => setShowResetConfirm(true)}
                    mainRef={mainRef}
                />
            )}
        </MedTubeShell>
    );
}