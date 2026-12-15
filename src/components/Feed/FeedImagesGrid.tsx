"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Layers, ImageOff, RefreshCw } from "lucide-react";
import { playSound } from "@/lib/soundManager";
import OfflineLottie from "@/components/OfflineLottie";

interface Props {
    feedImages: any[];
    loadedImages: Record<string, boolean>;
    setLoadedImages: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
    user: any;
    hasMoreImages: boolean;
    isLoadingImages: boolean;
    onLoadMore: () => void;
    onOpenPost: (groupKey: string, images: any[]) => void;
}

const vibrate = (p: number | number[] = 12) => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(p);
};

const tap = () => {
    playSound("ui-tap");
    vibrate(12);
};

// ── Thumbnail with offline / broken-image fallback ────────
// If the image fails to load (offline, CDN down, 404) we mark
// it failed so the loading shimmer stays visible and the browser's
// broken-image icon never appears.
function ThumbImage({
    src,
    alt,
    isLoaded,
    onLoad,
    onFail,
}: {
    src: string;
    alt: string;
    isLoaded: boolean;
    onLoad: () => void;
    onFail: () => void;
}) {
    return (
        <img
            src={src}
            alt={alt}
            loading="lazy"
            decoding="async"
            draggable={false}
            onLoad={onLoad}
            onError={onFail}
            className={`w-full h-full object-cover transition-opacity duration-200 ${isLoaded ? "opacity-100" : "opacity-0"
                }`}
        />
    );
}

/* ------------------------------------------------------------------ */
/*  Offline empty state — mirrors FeedQuestionsTab's QuestionsEmpty    */
/*  Same Lottie hero + violet Try again button + cache note.          */
/* ------------------------------------------------------------------ */
function OfflineImagesEmpty({
    loading,
    onRetry,
}: {
    loading: boolean;
    onRetry: () => void;
}) {
    return (
        <div className="w-full max-w-4xl mx-auto px-1">
            <div
                className="rounded-2xl bg-white dark:bg-[#161b22]
                           px-5 py-10 sm:py-14
                           flex flex-col items-center text-center
                           mb-2"
            >
                {/* Lottie — same asset as the OfflineOverlay */}
                <div className="w-40 h-40 sm:w-52 sm:h-52 md:w-60 md:h-60 shrink-0">
                    <OfflineLottie />
                </div>

                <h3
                    className="mt-5 text-lg sm:text-xl font-bold tracking-tight
                               text-slate-900 dark:text-white"
                >
                    No images loaded yet
                </h3>

                <p
                    className="mt-2 max-w-sm text-sm leading-relaxed
                               text-slate-500 dark:text-slate-400"
                >
                    You're offline and we haven't cached any images for this
                    feed yet. Move to a stronger connection and we'll load them
                    automatically.
                </p>

                <button
                    type="button"
                    onClick={() => {
                        tap();
                        onRetry();
                    }}
                    disabled={loading}
                    className="mt-6 h-11 px-5 rounded-2xl
                               bg-violet-600 text-white text-sm font-bold
                               flex items-center justify-center gap-2
                               active:scale-[0.97] transition-transform
                               disabled:opacity-60
                               focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60"
                    style={{ touchAction: "manipulation" }}
                >
                    <RefreshCw
                        className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                        strokeWidth={2.4}
                    />
                    {loading ? "Retrying…" : "Try again"}
                </button>

                <p className="mt-3 text-[11px] text-slate-400 dark:text-slate-500">
                    Cached images will still work offline once loaded.
                </p>
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Online empty state — compact chip, no Lottie                       */
/* ------------------------------------------------------------------ */
function OnlineImagesEmpty() {
    return (
        <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
            <div
                className="h-14 w-14 rounded-full
                           bg-slate-100 dark:bg-white/[0.06]
                           flex items-center justify-center mb-3"
            >
                <ImageOff className="h-6 w-6 text-slate-400 dark:text-slate-500" />
            </div>
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                No images yet
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 max-w-[240px] leading-snug">
                Be the first to share a visual
            </p>
        </div>
    );
}

export default function FeedImagesGrid({
    feedImages,
    loadedImages,
    setLoadedImages,
    hasMoreImages,
    isLoadingImages,
    onLoadMore,
    onOpenPost,
}: Props) {
    const sentinelRef = useRef<HTMLDivElement>(null);
    const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

    const [isOnline, setIsOnline] = useState<boolean>(
        typeof navigator !== "undefined" ? navigator.onLine : true
    );

    // Prevent offline card flashing during hydration
    const [booted, setBooted] = useState(false);
    useEffect(() => {
        setBooted(true);
    }, []);

    useEffect(() => {
        const handleOnline = () => setIsOnline(true);
        const handleOffline = () => setIsOnline(false);
        window.addEventListener("online", handleOnline);
        window.addEventListener("offline", handleOffline);
        setIsOnline(navigator.onLine);
        return () => {
            window.removeEventListener("online", handleOnline);
            window.removeEventListener("offline", handleOffline);
        };
    }, []);

    const posts = useMemo(() => {
        const groups = new Map<string, any[]>();
        for (const im of feedImages) {
            const key = im.post_group_id || `single_${im.id}`;
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key)!.push(im);
        }
        for (const [, imgs] of groups) {
            imgs.sort(
                (a, b) =>
                    (a.post_group_order ?? 0) - (b.post_group_order ?? 0)
            );
        }
        return Array.from(groups.entries()).map(([key, imgs]) => ({
            key,
            images: imgs,
            cover: imgs[0],
        }));
    }, [feedImages]);

    useEffect(() => {
        const node = sentinelRef.current;
        if (!node) return;
        const obs = new IntersectionObserver(
            (entries) => {
                if (
                    entries[0].isIntersecting &&
                    hasMoreImages &&
                    !isLoadingImages
                ) {
                    onLoadMore();
                }
            },
            { rootMargin: "600px 0px", threshold: 0 }
        );
        obs.observe(node);
        return () => obs.disconnect();
    }, [hasMoreImages, isLoadingImages, onLoadMore]);

    // Single source of truth for empty state
    const showEmpty = booted && posts.length === 0 && !isLoadingImages;
    const showOfflineEmpty = showEmpty && !isOnline;
    const showOnlineEmpty = showEmpty && isOnline;

    return (
        <div className="w-full max-w-4xl mx-auto px-1">
            {/* ── Offline empty → Lottie hero ──────────────── */}
            {showOfflineEmpty && (
                <OfflineImagesEmpty
                    loading={isLoadingImages}
                    onRetry={onLoadMore}
                />
            )}

            {/* ── Online empty → compact chip ──────────────── */}
            {showOnlineEmpty && <OnlineImagesEmpty />}

            {/* ── Grid ──────────────────────────────────────── */}
            {posts.length > 0 && (
                <div className="grid grid-cols-3 gap-1">
                    {posts.map((post, i) => {
                        const cover = post.cover;
                        const isMulti = post.images.length > 1;
                        const isLoaded = loadedImages[cover.id];
                        const hasFailed = failedImages[cover.id];
                        const thumbSrc = cover.image_url?.includes("cloudinary")
                            ? cover.image_url.replace(
                                "/upload/",
                                "/upload/w_400,h_400,c_fill,f_auto,q_auto/"
                            )
                            : cover.image_url;

                        return (
                            <button
                                key={post.key}
                                onClick={() => {
                                    tap();
                                    onOpenPost(post.key, post.images);
                                }}
                                className="relative aspect-square overflow-hidden rounded-lg
                                           bg-slate-100 dark:bg-white/[0.06]
                                           active:scale-[0.97] transition-transform"
                                style={{ touchAction: "manipulation" }}
                                aria-label={`Open post ${i + 1}`}
                            >
                                {/* Loading / failed shimmer stays visible if the
                                    image never loads (offline, CDN down). */}
                                {(!isLoaded || hasFailed) && (
                                    <div className="absolute inset-0 bg-slate-100 dark:bg-white/[0.06] animate-pulse" />
                                )}

                                {!hasFailed && (
                                    <ThumbImage
                                        src={thumbSrc}
                                        alt={cover.title || "Feed image"}
                                        isLoaded={isLoaded}
                                        onLoad={() =>
                                            setLoadedImages((prev) => ({
                                                ...prev,
                                                [cover.id]: true,
                                            }))
                                        }
                                        onFail={() =>
                                            setFailedImages((prev) => ({
                                                ...prev,
                                                [cover.id]: true,
                                            }))
                                        }
                                    />
                                )}

                                {isMulti && (
                                    <div className="absolute top-1.5 right-1.5
                                                    inline-flex items-center gap-0.5
                                                    bg-black/60 text-white
                                                    text-[10px] font-bold tabular-nums
                                                    px-1.5 py-0.5 rounded">
                                        <Layers size={10} strokeWidth={2.5} />
                                        <span>{post.images.length}</span>
                                    </div>
                                )}
                            </button>
                        );
                    })}
                </div>
            )}

            {/* ── Skeleton row ──────────────────────────────── */}
            {isLoadingImages && (
                <div className="grid grid-cols-3 gap-1 mt-1">
                    {Array.from({ length: 6 }).map((_, i) => (
                        <div
                            key={i}
                            className="aspect-square rounded-lg
                                       bg-slate-100 dark:bg-white/[0.06]
                                       animate-pulse"
                        />
                    ))}
                </div>
            )}

            <div ref={sentinelRef} className="h-16" />
        </div>
    );
}