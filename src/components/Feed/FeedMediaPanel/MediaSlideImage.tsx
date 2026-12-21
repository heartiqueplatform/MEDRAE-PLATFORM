// components/Feed/FeedMediaPanel/MediaSlideImage.tsx
"use client";

import { useEffect, useState } from "react";
import { ImageIcon } from "lucide-react";

/**
 * SlideImage — a single image inside the post/carousel stage.
 *
 * Smart fade-in (Option A, CSS-only):
 *  - While `loaded` is false → a pulse skeleton is shown behind the image.
 *  - When the image finishes loading → it fades in from blur + slight scale.
 *  - If the parent already knows the image is loaded (cache hit / preload /
 *    revisit), the image is rendered at full opacity on first paint — no
 *    animation is replayed.
 *  - On error → the offline fallback is shown and the skeleton never fades in.
 */
export function SlideImage({
    src,
    alt,
    eager,
    loaded,
    onLoad,
    onClick,
}: {
    src: string;
    alt: string;
    eager?: boolean;
    /** Parent-owned "is this image already loaded" flag. */
    loaded: boolean;
    onLoad: (e: React.SyntheticEvent<HTMLImageElement>) => void;
    onClick: (e: React.MouseEvent) => void;
}) {
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        setFailed(false);
    }, [src]);

    if (failed) {
        return (
            <div className="flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 pointer-events-none">
                <ImageIcon size={28} />
                <span className="text-[10px] mt-1">Image unavailable offline</span>
            </div>
        );
    }

    return (
        <>
            {/* Skeleton behind the image — visible only while loading. */}
            {!loaded && (
                <div
                    aria-hidden
                    className="absolute inset-0 animate-pulse bg-slate-100 dark:bg-white/[0.06]"
                />
            )}

            <img
                src={src}
                alt={alt}
                draggable={false}
                loading={eager ? "eager" : "lazy"}
                decoding="async"
                onLoad={onLoad}
                onError={() => setFailed(true)}
                onClick={onClick}
                className={[
                    "max-w-full max-h-full object-contain cursor-pointer select-none",
                    "transition-[opacity,filter,transform] duration-300 ease-out will-change-transform",
                    loaded
                        ? "opacity-100 blur-0 scale-100"
                        : "opacity-0 blur-sm scale-[1.03]",
                ].join(" ")}
            />
        </>
    );
}

/* ------------------------------------------------------------------ */
/*  Action button — reusable, breathable spacing                      */
/* ------------------------------------------------------------------ */

export function ActionButton({
    icon,
    label,
    active,
    activeColor = "blue",
    onClick,
}: {
    icon: React.ReactNode;
    label: string;
    active?: boolean;
    activeColor?: "blue" | "rose";
    onClick: () => void;
}) {
    const activeClass =
        activeColor === "rose"
            ? "text-rose-600 dark:text-rose-400"
            : "text-blue-600 dark:text-blue-400";

    return (
        <button
            onClick={onClick}
            className={`flex items-center justify-center gap-1.5
                        h-10 rounded-xl
                        text-[12px] font-bold
                        active:scale-[0.97] transition-all
                        ${active
                    ? activeClass
                    : "text-slate-600 dark:text-slate-300"
                }`}
            style={{ touchAction: "manipulation" }}
        >
            {icon}
            <span>{label}</span>
        </button>
    );
}