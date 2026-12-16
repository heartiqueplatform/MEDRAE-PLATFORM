// src/components/dailystatus/PostImage.tsx
import { memo, useEffect, useState } from "react";
import OfflineLottie from "@/components/OfflineLottie";
import { ImageOff } from "lucide-react";

export const PostImage = memo(function PostImage({
    src,
    alt = "status",
    onClick,
}: {
    src: string | null | undefined;
    alt?: string;
    onClick?: () => void;
}) {
    const [status, setStatus] = useState<"loading" | "loaded" | "error">("loading");

    useEffect(() => {
        setStatus(src ? "loading" : "error");
    }, [src]);

    if (!src) return null;

    return (
        <div className="relative flex min-h-[240px] w-full items-center justify-center overflow-hidden rounded-2xl bg-muted/40 sm:min-h-[280px] sm:rounded-lg">
            {status !== "error" && (
                <img
                    src={src}
                    alt={alt}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    onClick={status === "loaded" ? onClick : undefined}
                    className={`h-auto w-full max-h-[70vh] object-contain rounded-2xl transition-opacity duration-500 sm:max-h-[60vh] sm:max-w-[600px] sm:rounded-lg ${status === "loaded"
                        ? "opacity-100 cursor-zoom-in"
                        : "opacity-0 pointer-events-none absolute"
                        }`}
                    onLoad={() => setStatus("loaded")}
                    onError={() => setStatus("error")}
                />
            )}

            {status === "loading" && (
                <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-full h-full max-w-[600px] max-h-[60vh] rounded-2xl sm:rounded-lg bg-slate-200/60 dark:bg-slate-700/40 animate-pulse" />
                </div>
            )}

            {status === "error" && (
                <div className="flex flex-col items-center justify-center px-6 py-8 text-center">
                    <div className="w-32 h-32 sm:w-40 sm:h-40 shrink-0">
                        <OfflineLottie />
                    </div>
                    <p className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-slate-400">
                        <ImageOff className="w-3 h-3" />
                        Image unavailable
                    </p>
                </div>
            )}
        </div>
    );
});

export const PostSkeleton = memo(function PostSkeleton({
    hasImage = true,
}: {
    hasImage?: boolean;
}) {
    return (
        <div className="relative bg-white dark:bg-muted/30 sm:bg-transparent sm:dark:bg-transparent border-b border-slate-100 dark:border-white/5 sm:border-0 last:border-0 overflow-hidden">
            <div className="flex flex-col">
                <div className="flex items-center justify-between p-4 pb-2">
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-slate-200 dark:bg-slate-700 animate-pulse" />
                        <div className="flex flex-col gap-1.5">
                            <div className="h-3 w-28 rounded bg-slate-200 dark:bg-slate-700 animate-pulse" />
                            <div className="h-2 w-16 rounded bg-slate-200 dark:bg-slate-700 animate-pulse" />
                        </div>
                    </div>
                </div>
                <div className="px-4 pb-3 space-y-2">
                    <div className="h-3 w-full rounded bg-slate-200 dark:bg-slate-700 animate-pulse" />
                    <div className="h-3 w-4/5 rounded bg-slate-200 dark:bg-slate-700 animate-pulse" />
                </div>
                {hasImage && (
                    <div className="flex items-center justify-center py-2 sm:py-3">
                        <div className="w-full sm:max-w-[600px] h-64 sm:h-80 rounded-2xl sm:rounded-lg bg-slate-200 dark:bg-slate-700 animate-pulse" />
                    </div>
                )}
                <div className="px-4 py-2 flex items-center gap-2">
                    <div className="h-7 w-14 rounded-full bg-slate-200 dark:bg-slate-700 animate-pulse" />
                    <div className="h-7 w-14 rounded-full bg-slate-200 dark:bg-slate-700 animate-pulse" />
                    <div className="h-7 w-14 rounded-full bg-slate-200 dark:bg-slate-700 animate-pulse" />
                    <div className="flex-1" />
                    <div className="h-6 w-20 rounded-full bg-slate-200 dark:bg-slate-700 animate-pulse" />
                </div>
            </div>
        </div>
    );
});