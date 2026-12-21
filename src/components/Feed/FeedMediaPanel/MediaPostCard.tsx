// components/Feed/FeedMediaPanel/MediaPostCard.tsx
"use client";

import { Trash2, Heart, MessageCircle, MoreHorizontal, ImageIcon } from "lucide-react";
import { UserAvatar } from "@/components/ui/avatar";
import { SlideImage, ActionButton } from "./MediaSlideImage";
import { playSound } from "@/lib/soundManager";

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

const vibrate = (p: number | number[] = 15) => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(p);
};
const tap = () => {
    playSound("ui-tap");
    vibrate(12);
};

export function MediaPostCard({
    img,
    group,
    totalSlides,
    currentSlide,
    loadedImages,
    containerAspect,
    likesCount,
    commentsCount,
    hasLiked,
    user,
    touchStartX,
    touchDeltaX,
    swipeOffset,
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onFirstSlideLoad,
    onImageClick,
    onLikeToggle,
    onOpenComments,
    onDeleteImage,
    onShare,
}: {
    img: FeedImage;
    group: FeedImage[] | null;
    totalSlides: number;
    currentSlide: number;
    loadedImages: Record<string, boolean>;
    containerAspect: number | null | undefined;
    likesCount: number;
    commentsCount: number;
    hasLiked: boolean;
    user: any;
    touchStartX: React.MutableRefObject<number | null>;
    touchDeltaX: React.MutableRefObject<number>;
    swipeOffset: number;
    onTouchStart: (e: React.TouchEvent) => void;
    onTouchMove: (e: React.TouchEvent) => void;
    onTouchEnd: () => void;
    onFirstSlideLoad: (e: React.SyntheticEvent<HTMLImageElement>, slideId: string) => void;
    onImageClick: () => void;
    onLikeToggle: () => void;
    onOpenComments: () => void;
    onDeleteImage: (img: FeedImage) => void;
    onShare: () => void;
}) {
    const aspect =
        containerAspect !== undefined && containerAspect !== null
            ? String(containerAspect)
            : "4 / 5";

    return (
        <article className="rounded-2xl bg-white dark:bg-[#161b22] overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-3 py-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                    <UserAvatar
                        src={img.profiles?.avatar_url}
                        name={img.profiles?.name || "Member"}
                        size="sm"
                        className="!w-9 !h-9 shrink-0 ring-2 ring-slate-200 dark:ring-white/[0.08]"
                    />
                    <div className="flex flex-col min-w-0">
                        <span className="text-[13px] font-bold leading-tight text-slate-900 dark:text-white truncate">
                            {img.profiles?.name || "Member"}
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-wider
                                     text-slate-500 dark:text-slate-400 leading-none mt-1">
                            Shared a resource
                        </span>
                    </div>
                </div>
                <button
                    onClick={() => {
                        tap();
                        if (img.added_by === user?.id) onDeleteImage(img);
                    }}
                    className="h-9 w-9 rounded-full flex items-center justify-center
                           text-slate-400 dark:text-slate-500
                           active:bg-slate-100 dark:active:bg-white/5
                           transition-colors shrink-0"
                    style={{ touchAction: "manipulation" }}
                    aria-label={img.added_by === user?.id ? "Delete post" : "More"}
                >
                    {img.added_by === user?.id ? (
                        <Trash2 size={16} strokeWidth={2.25} />
                    ) : (
                        <MoreHorizontal size={16} strokeWidth={2.25} />
                    )}
                </button>
            </div>

            {/* Title */}
            {img.title && (
                <div className="px-3 pb-2">
                    <h3 className="text-[14px] font-bold text-slate-900 dark:text-white leading-snug">
                        {img.title}
                    </h3>
                </div>
            )}

            {/* Image stage */}
            <div
                className="relative w-full bg-white dark:bg-muted/30 flex items-center justify-center overflow-hidden touch-pan-y"
                style={{ aspectRatio: aspect, maxHeight: "600px" }}
                onTouchStart={onTouchStart}
                onTouchMove={onTouchMove}
                onTouchEnd={onTouchEnd}
            >
                {group && totalSlides > 1 ? (
                    <div
                        className="absolute inset-0 flex"
                        style={{
                            width: `${totalSlides * 100}%`,
                            transform: `translateX(-${(currentSlide * 100) / totalSlides}%) translateX(${totalSlides > 1 ? swipeOffset * (1 / totalSlides) : 0}px)`,
                            transition:
                                touchStartX.current === null
                                    ? "transform 320ms cubic-bezier(0.22, 1, 0.36, 1)"
                                    : "none",
                            willChange: "transform",
                        }}
                    >
                        {group.map((g, i) => {
                            const src = g.image_url.includes("cloudinary")
                                ? g.image_url.replace("/upload/", "/upload/w_800,f_auto,q_auto/")
                                : g.image_url;
                            return (
                                <div
                                    key={g.id}
                                    className="relative flex items-center justify-center"
                                    style={{
                                        width: `${100 / totalSlides}%`,
                                        flex: `0 0 ${100 / totalSlides}%`,
                                    }}
                                >
                                    <SlideImage
                                        src={src}
                                        alt={g.title || `Slide ${i + 1}`}
                                        eager={i === 0}
                                        loaded={!!loadedImages[g.id]}
                                        onLoad={(e) => onFirstSlideLoad(e, g.id)}
                                        onClick={(e) => {
                                            if (Math.abs(touchDeltaX.current) > 10) return;
                                            if (i === currentSlide) onImageClick();
                                        }}
                                    />
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <div className="absolute inset-0 flex items-center justify-center">
                        <SlideImage
                            src={
                                img.image_url.includes("cloudinary")
                                    ? img.image_url.replace("/upload/", "/upload/w_800,f_auto,q_auto/")
                                    : img.image_url
                            }
                            alt={img.title || "Feed image"}
                            eager
                            loaded={!!loadedImages[img.id]}
                            onLoad={(e) => onFirstSlideLoad(e, img.id)}
                            onClick={onImageClick}
                        />
                    </div>
                )}

                {/* Carousel chrome */}
                {totalSlides > 1 && (
                    <>
                        <div className="absolute top-3 left-3 z-20
                                    bg-black/60 text-white
                                    text-[10px] font-bold tabular-nums
                                    px-2 py-1 rounded-full">
                            {currentSlide + 1}/{totalSlides}
                        </div>
                        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20
                                    flex items-center gap-1 pointer-events-none">
                            {group!.map((_, i) => (
                                <div
                                    key={i}
                                    className={`h-1 rounded-full transition-all ${i === currentSlide ? "bg-white w-5" : "bg-white/50 w-1"}`}
                                />
                            ))}
                        </div>
                    </>
                )}

                {img.added_by === user?.id && (
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            tap();
                            onDeleteImage(img);
                        }}
                        className="absolute top-3 right-3 z-20
                               h-9 w-9 rounded-full
                               bg-black/60 text-white
                               flex items-center justify-center
                               active:scale-[0.92] transition-transform"
                        style={{ touchAction: "manipulation" }}
                        aria-label="Delete image"
                    >
                        <Trash2 size={14} />
                    </button>
                )}
            </div>

            {/* Meta + actions */}
            <div className="p-3 space-y-2">
                {img.description && (
                    <p className="text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed">
                        {img.description}
                    </p>
                )}

                {/* Stats row */}
                <div className="flex items-center justify-between
                            text-[11px] font-medium
                            text-slate-500 dark:text-slate-400
                            py-1">
                    <div className="flex items-center gap-1.5">
                        <span className="inline-flex items-center justify-center
                                     h-4 w-4 rounded-full bg-rose-600 text-white">
                            <Heart size={9} className="fill-current" />
                        </span>
                        <span className="tabular-nums">{likesCount}</span>
                    </div>
                    <button
                        onClick={() => {
                            tap();
                            onOpenComments();
                        }}
                        className="tabular-nums active:opacity-70 transition-opacity"
                        style={{ touchAction: "manipulation" }}
                    >
                        {commentsCount} comment{commentsCount === 1 ? "" : "s"}
                    </button>
                </div>

                {/* Action row */}
                <div className="grid grid-cols-3 gap-1
                            pt-2 border-t border-slate-100 dark:border-white/[0.04]">
                    <ActionButton
                        active={hasLiked}
                        activeColor="rose"
                        icon={<Heart size={16} strokeWidth={2.25} className={hasLiked ? "fill-current" : ""} />}
                        label={hasLiked ? "Liked" : "Like"}
                        onClick={onLikeToggle}
                    />
                    <ActionButton
                        icon={<MessageCircle size={16} strokeWidth={2.25} />}
                        label="Comment"
                        onClick={() => {
                            tap();
                            onOpenComments();
                        }}
                    />
                    <ActionButton
                        icon={
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
                                stroke="currentColor" strokeWidth="2.25"
                                strokeLinecap="round" strokeLinejoin="round">
                                <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                                <polyline points="16 6 12 2 8 6" />
                                <line x1="12" y1="2" x2="12" y2="15" />
                            </svg>
                        }
                        label="Share"
                        onClick={() => {
                            tap();
                            onShare();
                        }}
                    />
                </div>
            </div>
        </article>
    );
}