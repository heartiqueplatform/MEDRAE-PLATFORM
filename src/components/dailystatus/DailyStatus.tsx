// src/components/dailystatus/DailyStatus.tsx
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import OfflineLottie from "@/components/OfflineLottie";
import CreatePostLottie from "@/components/CreatePostLottie";
import { Sparkles } from "lucide-react";
import { clearPulse } from "@/lib/dailystatus/pulseStore";
import { loadSeenSet, saveSeenSet, flushSeenWrites } from "@/components/dailystatus/seenStore";
import { getCroppedImg } from "@/components/dailystatus/helpers";
import { type FeedFilter } from "@/components/dailystatus/types";
import { PostSkeleton } from "@/components/dailystatus/PostImage";
import { CommentsDrawer } from "@/components/dailystatus/CommentsDrawer";
import { FeedFilterBar } from "@/components/dailystatus/FeedFilterBar";
import { PostCard } from "@/components/dailystatus/PostCard";

import { useDailyStatusData } from "./useDailyStatusData";
import { partitionBySeen, SEEN_DWELL_MS } from "./seenSession";
import { DailyStatusComposer } from "./DailyStatusComposer";
import { DailyStatusCropModal } from "./DailyStatusCropModal";
import { DailyStatusFullscreen } from "./DailyStatusFullscreen";

import { useAuth } from "@/context/AuthProvider";
import { useConnectivity } from "@/context/ConnectivityContext";

function useAuthLite() {
    const { user } = useAuth();
    return { user };
}

export default function DailyStatus() {
    const {
        dailyPosts,
        loading,
        profileData,
        newPostsBanner,
        seenPostIds,
        setSeenPostIds,
        viewedRef,
        seenDwellRef,
        refresh,
        setNewPostsBanner,
        registerSeenTarget,
        recordView,
        handleToggleLike,
        createPost,
        deletePost,
        changeDuration,
        changeCommentCount,
    } = useDailyStatusData();

    const { user } = useAuthLite();
    const { isOnline } = useConnectivity();

    const [isOpen, setIsOpen] = useState(false);
    const [dailyContent, setDailyContent] = useState("");
    const [dailyDuration, setDailyDuration] = useState("24h");
    const [dailyImage, setDailyImage] = useState<File | null>(null);
    const [uploading, setUploading] = useState(false);
    const [openProfileId, setOpenProfileId] = useState<number | null>(null);
    const [fullscreenImage, setFullscreenImage] = useState<string | null>(null);
    const [showCropModal, setShowCropModal] = useState(false);
    const [imageToCrop, setImageToCrop] = useState<string | null>(null);
    const [crop, setCrop] = useState({ x: 0, y: 0 });
    const [zoom, setZoom] = useState(1);
    const [croppedAreaPixels, setCroppedAreaPixels] = useState<any>(null);
    const [commentsForPost, setCommentsForPost] = useState<any | null>(null);
    const [editingDurationPostId, setEditingDurationPostId] = useState<number | null>(null);
    const [savingDuration, setSavingDuration] = useState(false);
    const [filter, setFilter] = useState<FeedFilter>("all");
    const [showSeen, setShowSeen] = useState(false);
    const [confirmDeletePostId, setConfirmDeletePostId] = useState<number | null>(null);
    const [refreshing, setRefreshing] = useState(false);

    const cardRef = useRef<HTMLDivElement>(null);
    const observerRef = useRef<IntersectionObserver | null>(null);

    // Flush seen writes on logout / account switch
    useEffect(() => {
        if (!user?.id) {
            flushSeenWrites();
            clearPulse();
        }
    }, [user?.id]);

    // Clear pulse when the card scrolls into view
    useEffect(() => {
        if (!cardRef.current) return;
        const obs = new IntersectionObserver(
            (entries) => {
                entries.forEach((e) => {
                    if (e.isIntersecting) {
                        clearPulse();
                        setNewPostsBanner(0);
                    }
                });
            },
            { threshold: 0.4 }
        );
        obs.observe(cardRef.current);
        return () => obs.disconnect();
    }, [setNewPostsBanner]);

    // Dwell observer — marks seen + records server view, never filters out.
    useEffect(() => {
        if (!user?.id) return;
        if (observerRef.current) observerRef.current.disconnect();

        observerRef.current = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    const idAttr = entry.target.getAttribute("data-post-id");
                    if (!idAttr) return;
                    const numericId = Number(idAttr);
                    if (!numericId) return;

                    if (!entry.isIntersecting) {
                        const t = seenDwellRef.current.get(numericId);
                        if (t) {
                            clearTimeout(t);
                            seenDwellRef.current.delete(numericId);
                        }
                        return;
                    }

                    // Record the server view once per post per mount.
                    // recordView is offline-guarded inside useDailyStatusData.
                    recordView(numericId);

                    if (seenDwellRef.current.has(numericId)) return;
                    const timer = setTimeout(() => {
                        seenDwellRef.current.delete(numericId);
                        setSeenPostIds((prev) => {
                            if (prev.has(numericId)) return prev;
                            const next = new Set(prev);
                            next.add(numericId);
                            saveSeenSet(user.id, next);
                            return next;
                        });
                    }, SEEN_DWELL_MS);
                    seenDwellRef.current.set(numericId, timer);
                });
            },
            { threshold: 0.5 }
        );

        return () => {
            observerRef.current?.disconnect();
            seenDwellRef.current.forEach((t) => clearTimeout(t));
            seenDwellRef.current.clear();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id]);

    const setPostRef = useCallback(
        (el: HTMLDivElement | null) => registerSeenTarget(el, observerRef.current),
        [registerSeenTarget]
    );

    // ── Derived lists using the FIXED partition (viewed_by_me only) ──────
    const mine = useMemo(
        () => dailyPosts.filter((p) => p.user_id === user?.id),
        [dailyPosts, user?.id]
    );
    const others = useMemo(
        () => dailyPosts.filter((p) => p.user_id !== user?.id),
        [dailyPosts, user?.id]
    );
    const { unseen: unseenOthers, seen: seenOthers } = useMemo(
        () => partitionBySeen(others, seenPostIds),
        [others, seenPostIds]
    );
    const likedPosts = useMemo(() => dailyPosts.filter((p) => p.liked_by_me), [dailyPosts]);
    const withImage = useMemo(() => dailyPosts.filter((p) => !!p.image_url), [dailyPosts]);
    const withComments = useMemo(
        () => dailyPosts.filter((p) => (p.comment_count || 0) > 0),
        [dailyPosts]
    );

    const counts = useMemo(
        () => ({
            all: dailyPosts.length,
            mine: mine.length,
            unseen: unseenOthers.length,
            seen: seenOthers.length,
            liked: likedPosts.length,
            with_image: withImage.length,
            with_comments: withComments.length,
        }),
        [
            dailyPosts.length, mine.length, unseenOthers.length, seenOthers.length,
            likedPosts.length, withImage.length, withComments.length,
        ]
    );

    const visiblePosts = useMemo(() => {
        switch (filter) {
            case "mine": return mine;
            case "unseen": return unseenOthers;
            case "seen": return seenOthers;
            case "liked": return likedPosts;
            case "with_image": return withImage;
            case "with_comments": return withComments;
            case "all":
            default:
                return showSeen ? others : unseenOthers;
        }
    }, [
        filter, showSeen, mine, others, unseenOthers, seenOthers,
        likedPosts, withImage, withComments,
    ]);

    const hiddenOtherCount = seenOthers.length;

    const emptyCopy = useMemo(() => {
        switch (filter) {
            case "mine": return { title: "No posts from you yet", body: "Share an update above and it'll appear here." };
            case "unseen": return { title: "You're all caught up", body: "You've seen everything new from others. Your own posts stay here for you to manage." };
            case "seen": return { title: "Nothing seen yet", body: "Posts you've already read from others will show up here." };
            case "liked": return { title: "No liked posts", body: "Tap the heart on posts you want to keep handy." };
            case "with_image": return { title: "No image posts", body: "Posts with photos will collect here." };
            case "with_comments": return { title: "No conversations yet", body: "Posts with comments will show up here." };
            case "all":
            default:
                if (hiddenOtherCount > 0) {
                    return {
                        title: "You're all caught up",
                        body: "You've seen everything new from others. Tap “+ seen” to revisit them, or open “Mine” to see your own posts.",
                    };
                }
                return {
                    title: "The pulse is quiet",
                    body: "No posts from others yet. Tap “Mine” to see your own posts, or share something new above.",
                };
        }
    }, [filter, hiddenOtherCount]);

    // ── Handlers ─────────────────────────────────────────────────────────
    const handleManualRefresh = useCallback(async () => {
        setRefreshing(true);
        await refresh();
        setRefreshing(false);
        toast.success("Feed refreshed");
    }, [refresh]);

    const onImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            setImageToCrop(reader.result as string);
            setShowCropModal(true);
        };
        reader.readAsDataURL(file);
    };

    const onCropDone = async () => {
        if (!imageToCrop || !croppedAreaPixels) return;
        try {
            const croppedFile = await getCroppedImg(imageToCrop, croppedAreaPixels);
            setDailyImage(croppedFile);
            setShowCropModal(false);
            setImageToCrop(null);
            toast.success("Image cropped successfully!");
        } catch (e) {
            console.error("Crop error:", e);
            toast.error("Failed to crop image");
        }
    };

    const handlePost = async () => {
        setUploading(true);
        const ok = await createPost(dailyContent, dailyImage, dailyDuration);
        setUploading(false);
        if (ok) {
            setDailyContent("");
            setDailyImage(null);
            setIsOpen(false);
            setFilter("mine");
        }
    };

    const handleDeletePost = useCallback(
        async (postId: number, postUserId: string) => {
            if (user?.id !== postUserId) {
                toast.error("Permission denied", {
                    description: "You can only delete your own posts",
                });
                return;
            }
            if (confirmDeletePostId !== postId) {
                setConfirmDeletePostId(postId);
                setTimeout(() => {
                    setConfirmDeletePostId((cur) => (cur === postId ? null : cur));
                }, 3000);
                return;
            }
            setConfirmDeletePostId(null);
            await deletePost(postId, postUserId);
        },
        [user?.id, confirmDeletePostId, deletePost]
    );

    const handleDurationChange = useCallback(
        async (post: any, newDuration: string) => {
            setSavingDuration(true);
            await changeDuration(post, newDuration);
            setSavingDuration(false);
            setEditingDurationPostId(null);
        },
        [changeDuration]
    );

    return (
        <>
            <Card
                ref={cardRef}
                className="w-full border-0 bg-card sm:bg-transparent shadow-none sm:shadow-none rounded-xl sm:rounded-none overflow-hidden sm:overflow-visible"
            >
                <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-amber-500" />
                            <CardTitle className="text-xl tracking-tight dark:text-white">
                                Community Pulse
                            </CardTitle>
                        </div>
                        <button
                            onClick={handleManualRefresh}
                            disabled={refreshing}
                            className="inline-flex items-center px-2.5 py-1.5 rounded-full text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 disabled:opacity-50 disabled:cursor-not-allowed transition"
                        >
                            {refreshing ? "Refreshing..." : "Refresh"}
                        </button>
                    </div>
                </CardHeader>

                <CardContent className="p-0">
                    <div className="space-y-4">
                        <DailyStatusComposer
                            profileData={profileData}
                            dailyContent={dailyContent}
                            setDailyContent={setDailyContent}
                            dailyDuration={dailyDuration}
                            setDailyDuration={setDailyDuration}
                            dailyImage={dailyImage}
                            setDailyImage={setDailyImage}
                            previewUrl={null}
                            onImagePick={onImagePick}
                            onPost={handlePost}
                            uploading={uploading}
                            isOpen={isOpen}
                            setIsOpen={setIsOpen}
                        />

                        <AnimatePresence>
                            {newPostsBanner > 0 && (
                                <motion.div
                                    initial={{ opacity: 0, y: -10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -10 }}
                                    className="px-4 sm:px-0 sm:max-w-[680px] sm:mx-auto"
                                >
                                    <button
                                        onClick={handleManualRefresh}
                                        className="w-full py-2.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-none"
                                    >
                                        <Sparkles className="w-3.5 h-3.5" />
                                        {newPostsBanner} new post
                                        {newPostsBanner === 1 ? "" : "s"} — tap to refresh
                                    </button>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        <FeedFilterBar
                            filter={filter}
                            setFilter={setFilter}
                            counts={counts}
                            hiddenOtherCount={hiddenOtherCount}
                            showSeen={showSeen}
                            setShowSeen={setShowSeen}
                        />

                        <div className="space-y-4">
                            {loading ? (
                                <div className="space-y-4">
                                    <PostSkeleton hasImage />
                                    <PostSkeleton hasImage />
                                    <PostSkeleton hasImage={false} />
                                    <PostSkeleton hasImage />
                                </div>
                            ) : visiblePosts.length > 0 ? (
                                visiblePosts.map((post) => (
                                    <PostCard
                                        key={post.id}
                                        post={post}
                                        isMine={user?.id === post.user_id}
                                        openProfileId={openProfileId}
                                        editingDurationPostId={editingDurationPostId}
                                        savingDuration={savingDuration}
                                        setPostRef={setPostRef}
                                        setOpenProfileId={setOpenProfileId}
                                        setCommentsForPost={setCommentsForPost}
                                        setFullscreenImage={setFullscreenImage}
                                        setEditingDurationPostId={setEditingDurationPostId}
                                        handleToggleLike={handleToggleLike}
                                        handleDeletePost={handleDeletePost}
                                        handleDurationChange={handleDurationChange}
                                    />
                                ))
                            ) : !isOnline && dailyPosts.length === 0 ? (
                                // Offline AND no cached posts — honest offline state.
                                <div className="w-full py-10">
                                    <div className="flex flex-col items-center text-center px-6 max-w-sm mx-auto">
                                        <div className="w-40 h-40 sm:w-52 sm:h-52 shrink-0">
                                            <OfflineLottie />
                                        </div>
                                        <p className="mt-4 font-semibold text-slate-700 dark:text-slate-300">
                                            You're offline
                                        </p>
                                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                                            Community Pulse needs a connection. Posts you already loaded will stay visible.
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                <div className="w-full py-10">
                                    <div className="flex flex-col items-center text-center px-6 max-w-sm mx-auto">
                                        <div className="w-32 h-32 sm:w-40 sm:h-40 shrink-0 opacity-80">
                                            <CreatePostLottie />
                                        </div>
                                        <p className="mt-4 font-semibold text-slate-700 dark:text-slate-300">
                                            {emptyCopy.title}
                                        </p>
                                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                                            {emptyCopy.body}
                                        </p>
                                        {filter === "all" && counts.mine > 0 && (
                                            <button
                                                onClick={() => setFilter("mine")}
                                                className="mt-3 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-bold bg-blue-600 text-white hover:bg-blue-700 transition"
                                            >
                                                View my {counts.mine} post
                                                {counts.mine === 1 ? "" : "s"}
                                            </button>
                                        )}
                                        {filter !== "all" && (
                                            <button
                                                onClick={() => setFilter("all")}
                                                className="mt-4 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-bold bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 transition"
                                            >
                                                Clear filter
                                            </button>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </CardContent>
            </Card>

            <AnimatePresence>
                {commentsForPost && (
                    <CommentsDrawer
                        post={commentsForPost}
                        onClose={() => setCommentsForPost(null)}
                        currentProfile={profileData}
                        onCountChange={changeCommentCount}
                    />
                )}
            </AnimatePresence>

            <DailyStatusCropModal
                showCropModal={showCropModal}
                imageToCrop={imageToCrop}
                crop={crop}
                setCrop={setCrop}
                zoom={zoom}
                setZoom={setZoom}
                setCroppedAreaPixels={setCroppedAreaPixels}
                onCancel={() => { setShowCropModal(false); setImageToCrop(null); }}
                onDone={onCropDone}
            />

            <DailyStatusFullscreen
                fullscreenImage={fullscreenImage}
                onClose={() => setFullscreenImage(null)}
            />
        </>
    );
}