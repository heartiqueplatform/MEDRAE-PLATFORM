// components/Feed/FeedMediaPanel/MediaComposerModal.tsx
"use client";

import { useEffect, useState } from "react";
import { Upload, X } from "lucide-react";
import { CenteredModal } from "@/components/ui/CenteredModal";
import { uploadProgressStore, type UploadSnapshot } from "@/lib/uploadProgressStore";
import { persistPendingFiles } from "./pendingUploads";
import { playSound } from "@/lib/soundManager";

const MAX_FILES = 10;
const MAX_FILE_MB = 12;
const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;

const vibrate = (p: number | number[] = 15) => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(p);
};
const tap = () => {
    playSound("ui-tap");
    vibrate(12);
};

export function MediaComposerModal({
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
    userId,
}: {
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
    userId: string;
}) {
    const [isRelated, setIsRelated] = useState(false);
    const [uploadSnap, setUploadSnap] = useState<UploadSnapshot>(
        uploadProgressStore.get()
    );

    useEffect(() => {
        return uploadProgressStore.subscribe(setUploadSnap);
    }, []);

    // Reset composer when closed
    useEffect(() => {
        if (!showUpload) {
            setImageTitle("");
            setImageDescription("");
            setUploadFiles([]);
            setIsRelated(false);
        }
    }, [showUpload, setImageTitle, setImageDescription, setUploadFiles]);

    const handleUploadWithMetadata = async () => {
        if (uploadFiles.length === 0 || uploading) return;
        if (!handleImageUpload || typeof handleImageUpload !== "function") return;

        const related = uploadFiles.length > 1 ? isRelated : false;

        try {
            await persistPendingFiles(uploadFiles, {
                title: imageTitle,
                description: imageDescription,
                related,
                userId,
            });
        } catch {
            // IndexedDB blocked (private mode) — proceed anyway
        }

        handleImageUpload(related);
    };

    return (
        <CenteredModal
            open={showUpload}
            onClose={() => {
                if (uploading) return;
                setShowUpload(false);
            }}
            title="New post"
            subtitle={
                uploadFiles.length > 0
                    ? `${uploadFiles.length} selected`
                    : "Share photos with the community"
            }
            maxWidthClass="max-w-md"
            maxHeight="92dvh"
            locked={uploading}
            footer={
                <div className="px-4 py-3">
                    {uploading ? (
                        <div className="w-full">
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-[11.5px] font-bold text-slate-700 dark:text-slate-200">
                                    Uploading {uploadSnap.done} of{" "}
                                    {uploadSnap.total || uploadFiles.length}
                                </span>
                                <span className="text-[10.5px] font-bold tabular-nums text-slate-500 dark:text-slate-400">
                                    {uploadSnap.total > 0
                                        ? Math.round((uploadSnap.done / uploadSnap.total) * 100)
                                        : 0}
                                    %
                                </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-white/[0.08] overflow-hidden">
                                <div
                                    className="h-full rounded-full bg-blue-600 dark:bg-blue-400 transition-[width] duration-300 ease-out"
                                    style={{
                                        width: `${uploadSnap.total > 0
                                            ? Math.min(100, Math.round((uploadSnap.done / uploadSnap.total) * 100))
                                            : 0}%`,
                                    }}
                                />
                            </div>
                            <p className="mt-2 text-[10.5px] text-slate-500 dark:text-slate-400">
                                Please keep this screen open — uploads pause if you leave.
                            </p>
                        </div>
                    ) : (
                        <button
                            onClick={handleUploadWithMetadata}
                            disabled={uploadFiles.length === 0}
                            className={`w-full h-11 rounded-xl text-sm font-bold
                    flex items-center justify-center gap-2
                    transition-transform
                    ${uploadFiles.length === 0
                                    ? "bg-slate-200 dark:bg-white/[0.08] text-slate-400 dark:text-slate-500 cursor-not-allowed"
                                    : "bg-blue-600 text-white active:scale-[0.97]"
                                }`}
                            style={{ touchAction: "manipulation" }}
                        >
                            <Upload className="h-4 w-4" />
                            Post{" "}
                            {uploadFiles.length > 0
                                ? `${uploadFiles.length} ${uploadFiles.length === 1 ? "photo" : "photos"}`
                                : "now"}
                        </button>
                    )}
                </div>
            }
        >
            <div className="px-4 py-4 space-y-3">
                {/* Title */}
                <div className="space-y-1.5">
                    <label className="block text-[10px] font-bold uppercase tracking-wider
                          text-slate-500 dark:text-slate-400">
                        Title{" "}
                        <span className="normal-case tracking-normal opacity-70">(optional)</span>
                    </label>
                    <input
                        type="text"
                        value={imageTitle}
                        onChange={(e) => setImageTitle(e.target.value)}
                        placeholder="Give your post a title"
                        className="w-full h-11 px-3 rounded-xl
                       bg-slate-50 dark:bg-[#0d1117]
                       text-sm text-slate-900 dark:text-white
                       placeholder:text-slate-400 dark:placeholder:text-slate-500
                       border-0 outline-none
                       focus:ring-2 focus:ring-blue-500/40"
                        style={{ touchAction: "manipulation" }}
                    />
                </div>

                {/* Description */}
                <div className="space-y-1.5">
                    <label className="block text-[10px] font-bold uppercase tracking-wider
                          text-slate-500 dark:text-slate-400">
                        Description{" "}
                        <span className="normal-case tracking-normal opacity-70">(optional)</span>
                    </label>
                    <textarea
                        value={imageDescription}
                        onChange={(e) => setImageDescription(e.target.value)}
                        placeholder="Say something about this post…"
                        rows={3}
                        className="w-full px-3 py-2.5 rounded-xl
                       bg-slate-50 dark:bg-[#0d1117]
                       text-sm text-slate-900 dark:text-white
                       placeholder:text-slate-400 dark:placeholder:text-slate-500
                       border-0 outline-none resize-none
                       focus:ring-2 focus:ring-blue-500/40"
                        style={{ touchAction: "manipulation" }}
                    />
                </div>

                {/* Image picker */}
                <div className="space-y-1.5">
                    <label className="block text-[10px] font-bold uppercase tracking-wider
                          text-slate-500 dark:text-slate-400">
                        Photos ({uploadFiles.length}/{MAX_FILES})
                    </label>

                    {uploadFiles.length > 0 && (
                        <div className="grid grid-cols-3 gap-1.5">
                            {uploadFiles.map((file, i) => (
                                <div
                                    key={i}
                                    className="relative aspect-square rounded-xl overflow-hidden
                                   bg-slate-100 dark:bg-white/[0.06]"
                                >
                                    <img
                                        src={URL.createObjectURL(file)}
                                        className="w-full h-full object-cover"
                                        alt={`Preview ${i}`}
                                        loading="lazy"
                                    />
                                    <button
                                        onClick={() => {
                                            tap();
                                            setUploadFiles(uploadFiles.filter((_, idx) => idx !== i));
                                        }}
                                        disabled={uploading}
                                        className="absolute top-1 right-1
                                       h-6 w-6 rounded-full
                                       bg-black/60 text-white
                                       flex items-center justify-center
                                       active:scale-[0.92] transition-transform
                                       disabled:opacity-40"
                                        style={{ touchAction: "manipulation" }}
                                        aria-label="Remove"
                                    >
                                        <X className="h-3 w-3" strokeWidth={2.75} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}

                    <label
                        className="relative cursor-pointer flex flex-col items-center justify-center
                       min-h-[100px] rounded-xl
                       border border-dashed
                       border-slate-200 dark:border-white/[0.1]
                       active:bg-slate-50 dark:active:bg-white/[0.03]
                       transition-colors"
                        style={{ touchAction: "manipulation" }}
                    >
                        <div className="flex flex-col items-center p-4">
                            <div className="h-9 w-9 rounded-full
                                bg-blue-50 dark:bg-blue-400/10
                                flex items-center justify-center mb-2">
                                <Upload size={16} className="text-blue-600 dark:text-blue-400" />
                            </div>
                            <span className="text-[12px] font-bold text-slate-700 dark:text-slate-200">
                                {uploadFiles.length > 0 ? "Add more photos" : "Tap to select photos"}
                            </span>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                                Up to {MAX_FILES} images
                            </span>
                        </div>
                        <input
                            type="file"
                            multiple
                            className="hidden"
                            accept="image/*"
                            disabled={uploading}
                            onChange={(e) => {
                                const picked = Array.from(e.target.files || []);
                                const safe = picked.filter((f) => f.size <= MAX_FILE_BYTES);
                                const remaining = MAX_FILES - uploadFiles.length;
                                const limited = safe.slice(0, remaining);
                                setUploadFiles((prev) => [...prev, ...limited].slice(0, MAX_FILES));
                                e.target.value = "";
                            }}
                        />
                    </label>
                </div>

                {/* Related toggle */}
                {uploadFiles.length > 1 && (
                    <button
                        type="button"
                        role="switch"
                        aria-checked={isRelated}
                        onClick={() => {
                            tap();
                            setIsRelated((v) => !v);
                        }}
                        className={`w-full flex items-center justify-between gap-3
            p-3 rounded-xl transition-colors
            ${isRelated
                                ? "bg-blue-50 dark:bg-blue-400/10"
                                : "bg-slate-50 dark:bg-[#0d1117]"
                            }`}
                        style={{ touchAction: "manipulation" }}
                    >
                        <div className="text-left min-w-0 flex-1">
                            <p
                                className={`text-[12px] font-bold leading-tight ${isRelated
                                    ? "text-blue-700 dark:text-blue-300"
                                    : "text-slate-900 dark:text-white"
                                    }`}
                            >
                                Related post
                            </p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                                Show as one carousel post
                            </p>
                        </div>
                        <span
                            className={`relative inline-flex shrink-0 items-center
                h-6 w-11 rounded-full transition-colors
                ${isRelated
                                    ? "bg-blue-600"
                                    : "bg-slate-200 dark:bg-white/[0.12]"
                                }`}
                        >
                            <span
                                className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm
                    transform transition-transform duration-200 ease-out
                    ${isRelated ? "translate-x-[22px]" : "translate-x-[2px]"}`}
                            />
                        </span>
                    </button>
                )}
            </div>
        </CenteredModal>
    );
}