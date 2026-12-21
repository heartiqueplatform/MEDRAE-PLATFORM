// components/Feed/FeedMediaPanel/FeedMediaPanel.tsx
"use client";

import { useEffect, useState, useCallback, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ImageIcon } from "lucide-react";
import CommentsModal from "@/components/Feed/CommentsModal";
import { UserAvatar } from "@/components/ui/avatar";
import { playSound } from "@/lib/soundManager";
import { MediaPostCard } from "./MediaPostCard";
import { MediaComposerModal } from "./MediaComposerModal";
import {
    statsCache,
    commentsCache,
    groupAspectCache,
    getStatsCacheKey,
    readStatsFromLS,
    writeStatsToLS,
    readCommentsFromLS,
    writeCommentsToLS,
    readAspectFromLS,
    writeAspectToLS,
    isStatsFresh,
    isOffline,
    clearMediaPanelCaches,
    COMMENTS_CACHE_PREFIX,
} from "./mediaCache";
import { fetchStatsBatch, fetchComments, markImageSeen } from "./mediaData";

export { clearMediaPanelCaches };

type FeedImage = {
    id: string;
    image_url: string;
    title?: string;
    description?: string;
    added_by?: string;
    post_group_id?: string | null;
    post_group_order?: number | null;
    profiles?: { name?: string; avatar_url?: string };
};

interface Props {
    index: number;
    groupKey: string;
    feedImages: FeedImage[];
    loadedImages: Record<string, boolean>;
    setLoadedImages: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
    session: any;
    supabase: any;
    user: any;
    openViewer: (img: FeedImage) => void;
    handleDeleteImage: (img: FeedImage) => void;
    showUpload: boolean;
    setShowUpload: React.Dispatch<React.SetStateAction<boolean>>;
    uploadFiles: File[];
    setUploadFiles: React.Dispatch<React.SetStateAction<File[]>>;
    uploading: boolean;
    handleImageUpload: (isRelated: boolean) => void;
    imageTitle: string;
    setImageTitle: React.Dispatch<React.SetStateAction<string>>;
    imageDescription: string;
    setImageDescription: React.Dispatch<React.SetStateAction<string>>;
}

const vibrate = (p: number | number[] = 15) => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(p);
};
const tap = () => {
    playSound("ui-tap");
    vibrate(12);
};

export default function FeedMediaPanel({
    index,
    groupKey,
    feedImages,
    loadedImages,
    setLoadedImages,
    session,
    supabase,
    user,
    openViewer,
    handleDeleteImage,
    showUpload,
    setShowUpload,
    uploadFiles,
    setUploadFiles,
    uploading,
    handleImageUpload,
    imageTitle,
    setImageTitle,
    imageDescription,
    setImageDescription,
}: Props) {
    const [commentsCount, setCommentsCount] = useState(0);
    const [likesCount, setLikesCount] = useState(0);
    const [hasLiked, setHasLiked] = useState(false);
    const [isCommentModalOpen, setIsCommentModalOpen] = useState(false);
    const [imageReplyTo, setImageReplyTo] = useState<string | null>(null);
    const [comments, setComments] = useState<any[]>([]);
    const [commentText, setCommentText] = useState("");
    const [isSubmittingComment, setIsSubmittingComment] = useState(false);
    const [isLoadingData, setIsLoadingData] = useState(true);
    const [isCommentsLoaded, setIsCommentsLoaded] = useState(false);
    const [currentSlide, setCurrentSlide] = useState(0);
    const [lockedAspect, setLockedAspect] = useState<number | null>(null);

    const touchStartX = useRef<number | null>(null);
    const touchStartY = useRef<number | null>(null);
    const touchDeltaX = useRef<number>(0);
    const [swipeOffset, setSwipeOffset] = useState<number>(0);
    const isMounted = useRef(true);

    const group = useMemo<FeedImage[] | null>(() => {
        if (!groupKey) return null;
        const imgs = feedImages.filter((im) => {
            const key = im.post_group_id || `single_${im.id}`;
            return key === groupKey;
        });
        if (imgs.length === 0) return null;
        return imgs.sort(
            (a, b) => (a.post_group_order ?? 0) - (b.post_group_order ?? 0)
        );
    }, [feedImages, groupKey]);

    const img: FeedImage | null = group ? group[currentSlide] || group[0] : null;
    const totalSlides = group?.length || 0;

    useEffect(() => {
        if (!groupKey) {
            setLockedAspect(null);
            return;
        }
        const cached = groupAspectCache.get(groupKey) ?? readAspectFromLS(groupKey);
        setLockedAspect(cached ?? null);
    }, [groupKey]);

    useEffect(() => {
        setCurrentSlide(0);
    }, [groupKey]);

    /* ── Preload all slides ─────────────────────────────── */
    useEffect(() => {
        if (!group || group.length <= 1) return;
        let cancelled = false;
        const preloaders: HTMLImageElement[] = [];
        group.forEach((g, i) => {
            if (i === 0) return;
            const im = new Image();
            im.decoding = "async";
            im.src = g.image_url.includes("cloudinary")
                ? g.image_url.replace("/upload/", "/upload/w_800,f_auto,q_auto/")
                : g.image_url;
            im.onload = () => {
                if (!cancelled && isMounted.current) {
                    setLoadedImages((prev) => ({ ...prev, [g.id]: true }));
                }
            };
            preloaders.push(im);
        });
        return () => {
            cancelled = true;
            preloaders.forEach((im) => { im.onload = null; });
        };
    }, [group, setLoadedImages]);

    /* ── Stats ─────────────────────────────────────────── */
    useEffect(() => {
        if (!img?.id || !user?.id) {
            setIsLoadingData(false);
            return;
        }
        isMounted.current = true;

        const load = async () => {
            const mem = statsCache.get(getStatsCacheKey(user.id, img!.id));
            const ls = readStatsFromLS(user.id, img!.id);
            const cached = mem ?? ls;

            if (cached) {
                setLikesCount(cached.likes);
                setCommentsCount(cached.comments);
                setHasLiked(cached.hasLiked);
                setIsLoadingData(false);
                if (isStatsFresh(cached.at)) return;
            } else {
                setIsLoadingData(true);
            }

            try {
                const map = await fetchStatsBatch(supabase, user.id, [img!.id]);
                const stats = map.get(img!.id);
                if (stats && isMounted.current) {
                    setLikesCount(stats.likes);
                    setCommentsCount(stats.comments);
                    setHasLiked(stats.hasLiked);
                }
            } finally {
                if (isMounted.current) setIsLoadingData(false);
            }
        };
        load();
        return () => { isMounted.current = false; };
    }, [img?.id, user?.id, supabase]);

    /* ── Prefetch stats for all slides ──────────────────── */
    useEffect(() => {
        if (!group || group.length <= 1 || !user?.id) return;
        const ids = group.map((g) => g.id);
        const uncached = ids.filter((id) => {
            const mem = statsCache.get(getStatsCacheKey(user.id, id));
            if (mem && isStatsFresh(mem.at)) return false;
            const ls = readStatsFromLS(user.id, id);
            if (ls && isStatsFresh(ls.at)) return false;
            return true;
        });
        if (uncached.length === 0) return;
        let cancelled = false;
        (async () => {
            try { await fetchStatsBatch(supabase, user.id, uncached); } catch { /* ignore */ }
            if (cancelled) return;
        })();
        return () => { cancelled = true; };
    }, [group, user?.id, supabase]);

    /* ── Comments ───────────────────────────────────────── */
    const loadComments = useCallback(async () => {
        if (!img?.id) return;
        if (isCommentsLoaded) return;
        const rows = await fetchComments(supabase, img.id);
        if (isMounted.current) {
            setComments(rows);
            setCommentsCount(rows.length);
            setIsCommentsLoaded(true);
        }
    }, [img?.id, supabase, isCommentsLoaded]);

    useEffect(() => {
        if (isCommentModalOpen && img?.id && !isCommentsLoaded) loadComments();
    }, [isCommentModalOpen, img?.id, loadComments, isCommentsLoaded]);

    /* ── Like ───────────────────────────────────────────── */
    const handleLikeToggle = async () => {
        if (!user || !img) return;
        tap();
        const currentlyLiked = hasLiked;
        setHasLiked(!currentlyLiked);
        setLikesCount((prev) => (currentlyLiked ? Math.max(0, prev - 1) : prev + 1));

        const cacheKey = getStatsCacheKey(user.id, img.id);
        const existing = statsCache.get(cacheKey);
        if (existing) {
            const next = {
                ...existing,
                likes: currentlyLiked ? Math.max(0, existing.likes - 1) : existing.likes + 1,
                hasLiked: !currentlyLiked,
                at: Date.now(),
            };
            statsCache.set(cacheKey, next);
            writeStatsToLS(user.id, img.id, next);
        }

        if (isOffline()) return;

        try {
            if (currentlyLiked) {
                await supabase
                    .from("qfeed_images_likes")
                    .delete()
                    .eq("image_id", img.id)
                    .eq("user_id", user.id);
            } else {
                await supabase
                    .from("qfeed_images_likes")
                    .insert({ image_id: img.id, user_id: user.id });
                markImageSeen(supabase, user.id, img.id);
            }
        } catch {
            setHasLiked(currentlyLiked);
            setLikesCount((prev) => (currentlyLiked ? prev + 1 : Math.max(0, prev - 1)));
            if (existing) {
                statsCache.set(cacheKey, existing);
                writeStatsToLS(user.id, img.id, existing);
            }
        }
    };

    const handleImageClick = () => {
        if (!img?.image_url) return;
        tap();
        openViewer({
            ...img,
            image_url: img.image_url,
            title: img.title || "Image",
            description: img.description || "",
        });
    };

    /* ── Swipe ──────────────────────────────────────────── */
    const SWIPE_THRESHOLD = 60;

    const handleTouchStart = (e: React.TouchEvent) => {
        if (totalSlides <= 1) return;
        touchStartX.current = e.touches[0].clientX;
        touchStartY.current = e.touches[0].clientY;
        touchDeltaX.current = 0;
        setSwipeOffset(0);
    };

    const handleTouchMove = (e: React.TouchEvent) => {
        if (touchStartX.current === null || totalSlides <= 1) return;
        const dx = e.touches[0].clientX - touchStartX.current;
        const dy = e.touches[0].clientY - (touchStartY.current ?? 0);
        if (Math.abs(dy) > Math.abs(dx) * 1.5) return;
        touchDeltaX.current = dx;
        const capped = Math.max(-80, Math.min(80, dx));
        setSwipeOffset(capped);
    };

    const handleTouchEnd = () => {
        if (touchStartX.current === null || totalSlides <= 1) {
            setSwipeOffset(0);
            return;
        }
        const dx = touchDeltaX.current;
        if (dx <= -SWIPE_THRESHOLD && currentSlide < totalSlides - 1) {
            setCurrentSlide((s) => Math.min(totalSlides - 1, s + 1));
        } else if (dx >= SWIPE_THRESHOLD && currentSlide > 0) {
            setCurrentSlide((s) => Math.max(0, s - 1));
        }
        touchStartX.current = null;
        touchStartY.current = null;
        touchDeltaX.current = 0;
        setSwipeOffset(0);
    };

    /* ── Comment actions ────────────────────────────────── */
    const handleDeleteComment = async (commentId: string) => {
        if (isOffline()) return;
        const { error } = await supabase
            .from("qfeed_images_comments")
            .delete()
            .eq("id", commentId)
            .eq("user_id", user.id);
        if (error) throw error;
        if (img?.id) {
            commentsCache.delete(img.id);
            try { localStorage.removeItem(COMMENTS_CACHE_PREFIX + img.id); } catch { /* */ }
            setComments((prev) =>
                prev.filter((c) => c.id !== commentId && c.parent_id !== commentId)
            );
            setCommentsCount((prev) => Math.max(0, prev - 1));
        }
    };

    const handlePostComment = async () => {
        if (!img || !commentText.trim() || !user || isSubmittingComment) return;
        if (isOffline()) return;
        setIsSubmittingComment(true);
        try {
            const { data: inserted, error } = await supabase
                .from("qfeed_images_comments")
                .insert({
                    image_id: img.id,
                    user_id: user.id,
                    content: commentText.trim(),
                })
                .select(
                    "id, content, created_at, user_id, parent_id, profiles:user_id(name, avatar_url)"
                )
                .single();

            if (error) throw error;

            if (inserted) {
                setComments((prev) => [...prev, inserted]);
                setCommentsCount((prev) => prev + 1);
                setCommentText("");
                markImageSeen(supabase, user.id, img.id);
                commentsCache.delete(img.id);
                try { localStorage.removeItem(COMMENTS_CACHE_PREFIX + img.id); } catch { /* */ }
            }
        } catch (err) {
            if (!isOffline()) console.warn("[MediaPanel] post comment failed:", err);
        } finally {
            setIsSubmittingComment(false);
        }
    };

    /* ── Locked aspect ──────────────────────────────────── */
    const containerAspect =
        lockedAspect ?? groupAspectCache.get(groupKey ?? "") ?? readAspectFromLS(groupKey ?? "");

    const handleFirstSlideLoad = (
        e: React.SyntheticEvent<HTMLImageElement>,
        slideId: string
    ) => {
        const el = e.currentTarget;
        setLoadedImages((prev) => ({ ...prev, [slideId]: true }));

        if (currentSlide === 0 && !containerAspect && el.naturalWidth && el.naturalHeight) {
            const ratio = el.naturalWidth / el.naturalHeight;
            groupAspectCache.set(groupKey ?? "", ratio);
            writeAspectToLS(groupKey ?? "", ratio);
            setLockedAspect(ratio);
        }
    };

    /* ── Loading skeleton ───────────────────────────────── */
    if (isLoadingData && img) {
        return (
            <div className="w-full mb-2">
                <div className="rounded-2xl overflow-hidden bg-white dark:bg-[#161b22] animate-pulse">
                    <div className="flex items-center justify-between p-3">
                        <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/[0.06]" />
                            <div className="flex flex-col gap-1.5">
                                <div className="h-3 w-24 rounded bg-slate-100 dark:bg-white/[0.06]" />
                                <div className="h-2.5 w-32 rounded bg-slate-100 dark:bg-white/[0.06]" />
                            </div>
                        </div>
                        <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.06]" />
                    </div>
                    <div
                        className="w-full bg-slate-100 dark:bg-white/[0.06]"
                        style={{
                            aspectRatio:
                                containerAspect !== undefined && containerAspect !== null
                                    ? String(containerAspect)
                                    : "1 / 1",
                            maxHeight: "600px",
                        }}
                    />
                    <div className="p-3 space-y-3">
                        <div className="h-3 w-2/3 rounded bg-slate-100 dark:bg-white/[0.06]" />
                        <div className="flex gap-2 pt-1">
                            <div className="flex-1 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06]" />
                            <div className="flex-1 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06]" />
                            <div className="flex-1 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06]" />
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="w-full">
            {img && (
                <>
                    {/* Composer prompt */}
                    <div className="rounded-2xl bg-white dark:bg-[#161b22] p-3 mb-3">
                        <div className="flex gap-2.5 items-center">
                            <UserAvatar
                                src={user?.user_metadata?.avatar_url}
                                name={
                                    user?.user_metadata?.full_name ||
                                    user?.email?.split("@")[0] ||
                                    "You"
                                }
                                size="sm"
                                className="!w-9 !h-9 shrink-0 ring-2 ring-slate-200 dark:ring-white/[0.08]"
                            />
                            <button
                                onClick={() => {
                                    if (uploading) return;
                                    tap();
                                    setShowUpload(!showUpload);
                                }}
                                className="flex-1 text-left px-3.5 h-10 rounded-full
                                       bg-slate-100 dark:bg-white/[0.06]
                                       text-slate-500 dark:text-slate-400
                                       text-[12.5px] font-medium
                                       active:scale-[0.98] transition-transform"
                                style={{ touchAction: "manipulation" }}
                            >
                                Share something visual,{" "}
                                {user?.user_metadata?.full_name?.split(" ")[0] || "Friend"}
                            </button>
                        </div>
                        <div className="flex items-center gap-1 mt-2 pt-2
                                    border-t border-slate-100 dark:border-white/[0.04]">
                            <button
                                onClick={() => {
                                    if (uploading) return;
                                    tap();
                                    setShowUpload(true);
                                }}
                                className="flex-1 flex items-center justify-center gap-1.5
                                       h-9 rounded-lg
                                       text-[12px] font-bold
                                       text-slate-600 dark:text-slate-300
                                       active:bg-slate-100 dark:active:bg-white/5
                                       transition-colors"
                                style={{ touchAction: "manipulation" }}
                            >
                                <ImageIcon className="text-emerald-600 dark:text-emerald-400" size={16} />
                                Photo / Video
                            </button>
                        </div>
                    </div>

                    <MediaPostCard
                        img={img}
                        group={group}
                        totalSlides={totalSlides}
                        currentSlide={currentSlide}
                        loadedImages={loadedImages}
                        containerAspect={containerAspect}
                        likesCount={likesCount}
                        commentsCount={commentsCount}
                        hasLiked={hasLiked}
                        user={user}
                        touchStartX={touchStartX}
                        touchDeltaX={touchDeltaX}
                        swipeOffset={swipeOffset}
                        onTouchStart={handleTouchStart}
                        onTouchMove={handleTouchMove}
                        onTouchEnd={handleTouchEnd}
                        onFirstSlideLoad={handleFirstSlideLoad}
                        onImageClick={handleImageClick}
                        onLikeToggle={handleLikeToggle}
                        onOpenComments={() => setIsCommentModalOpen(true)}
                        onDeleteImage={handleDeleteImage}
                        onShare={() => {
                            const message =
                                "Join to learn with visuals and high-quality questions on Medrae! https://medrae.vercel.app";
                            window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank");
                        }}
                    />

                    {/* Section divider */}
                    <div className="flex items-center gap-2 py-3 opacity-60">
                        <div className="h-px flex-1 bg-slate-200 dark:bg-white/[0.06]" />
                        <span className="text-[9px] font-bold uppercase tracking-widest
                                     text-slate-500 dark:text-slate-400">
                            Community spotlight
                        </span>
                        <div className="h-px flex-1 bg-slate-200 dark:bg-white/[0.06]" />
                    </div>
                </>
            )}

            <MediaComposerModal
                showUpload={showUpload}
                setShowUpload={setShowUpload}
                uploadFiles={uploadFiles}
                setUploadFiles={setUploadFiles}
                uploading={uploading}
                handleImageUpload={handleImageUpload}
                imageTitle={imageTitle}
                setImageTitle={setImageTitle}
                imageDescription={imageDescription}
                setImageDescription={setImageDescription}
                userId={user?.id ?? ""}
            />

            {isCommentModalOpen && img && (
                <CommentsModal
                    variant="image"
                    entityId={img.id}
                    activeQuestion={img.id}
                    setActiveQuestion={(v: any) => setIsCommentModalOpen(!!v)}
                    questions={[
                        {
                            id: img.id,
                            question_text: img.title || "Shared image",
                            quiz_title: img.profiles?.name || "Community",
                        },
                    ]}
                    comments={comments}
                    user={user}
                    replyTo={imageReplyTo}
                    setReplyTo={setImageReplyTo}
                    toggleCommentLike={() => { }}
                    newComment={commentText}
                    setNewComment={setCommentText}
                    addComment={handlePostComment}
                    deleteComment={handleDeleteComment}
                    leftPanel={
                        <img
                            src={
                                img.image_url?.includes("cloudinary")
                                    ? img.image_url.replace("/upload/", "/upload/w_1200,f_auto,q_auto/")
                                    : img.image_url
                            }
                            alt={img.title || "Image"}
                            className="max-w-full max-h-full object-contain"
                            draggable={false}
                        />
                    }
                />
            )}
        </div>
    );
}