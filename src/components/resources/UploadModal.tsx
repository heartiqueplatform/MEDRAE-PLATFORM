// src/components/resources/UploadModal.tsx
//
// Staged-upload modal. Dropzone ONLY stages files (no auto-upload).
// "Complete submission" uploads everything staged.
// NOTE: Upload path (Cloudinary) is UNCHANGED from the previous version.
// Pending A/B decision before changing.

import React, { useState } from "react";
import { CenteredModal } from "@/components/ui/CenteredModal";
import { Input } from "@/components/ui/input";
import {
    CheckCircle2,
    FilePlus,
    UploadCloud,
    XCircle,
} from "lucide-react";
import { BLOCK_CATEGORIES } from "./types";

export type UploadFormState = {
    title: string;
    description: string;
    block: string;
    course: string;
    fileType: string;
};

export type UploadModalProps = {
    open: boolean;
    onClose: () => void;
    form: UploadFormState;
    setForm: (next: UploadFormState) => void;
    stagedFiles: File[];
    setStagedFiles: (files: File[]) => void;
    uploading: boolean;
    uploadProgress: number | null;
    onSubmit: (files: File[]) => void;
    onCancelUpload: () => void;
    onCourseChange: (value: string) => void;
};

export function UploadModal({
    open,
    onClose,
    form,
    setForm,
    stagedFiles,
    setStagedFiles,
    uploading,
    uploadProgress,
    onSubmit,
    onCancelUpload,
    onCourseChange,
}: UploadModalProps) {
    const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!e.target.files) return;
        const next = Array.from(e.target.files);
        setStagedFiles(next);
    };

    return (
        <CenteredModal
            open={open}
            onClose={onClose}
            title="Contribute to library"
            subtitle="Add study material for your block"
            maxWidthClass="max-w-2xl"
            maxHeight="90vh"
        >
            <div className="p-4 space-y-4">
                <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-lg bg-emerald-50 dark:bg-emerald-400/10 flex items-center justify-center shrink-0">
                        <UploadCloud className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Fill in what you know — everything is optional except the file.
                    </p>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                    <div className="space-y-1.5">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 ml-1">
                            Course (optional)
                        </label>
                        <Input
                            placeholder="e.g. Nursing BSc"
                            value={form.course}
                            onChange={(e) => onCourseChange(e.target.value)}
                            className="h-10 rounded-xl bg-slate-50 dark:bg-[#0d1117] border-0 focus-visible:ring-2 focus-visible:ring-emerald-500/40 text-sm"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 ml-1">
                            Academic block
                        </label>
                        <select
                            value={form.block}
                            onChange={(e) => setForm({ ...form, block: e.target.value })}
                            className="w-full h-10 rounded-xl bg-slate-50 dark:bg-[#0d1117] border-0 px-3 text-sm font-medium outline-none focus:ring-2 focus:ring-emerald-500/40 cursor-pointer"
                        >
                            {BLOCK_CATEGORIES.map((b) => (
                                <option key={b.id} value={b.id}>
                                    {b.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="space-y-1.5 md:col-span-2">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 ml-1">
                            Brief description
                        </label>
                        <Input
                            placeholder="What is this resource about?"
                            value={form.description}
                            onChange={(e) =>
                                setForm({ ...form, description: e.target.value })
                            }
                            className="h-10 rounded-xl bg-slate-50 dark:bg-[#0d1117] border-0 focus-visible:ring-2 focus-visible:ring-emerald-500/40 text-sm"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 ml-1">
                            Format type
                        </label>
                        <select
                            value={form.fileType}
                            onChange={(e) => setForm({ ...form, fileType: e.target.value })}
                            className="w-full h-10 rounded-xl bg-slate-50 dark:bg-[#0d1117] border-0 px-3 text-sm font-medium outline-none focus:ring-2 focus:ring-emerald-500/40 cursor-pointer"
                        >
                            <option value="pdf">PDF Document</option>
                            <option value="video">Video Tutorial</option>
                            <option value="audio">Audio Lecture</option>
                            <option value="link">Web Link</option>
                        </select>
                    </div>
                </div>

                <label className="group block w-full border-2 border-dashed border-slate-200 dark:border-white/[0.08] rounded-2xl p-5 text-center cursor-pointer bg-slate-50 dark:bg-[#0d1117] active:scale-[0.99] transition-transform">
                    <input
                        type="file"
                        accept=".pdf"
                        multiple
                        className="hidden"
                        onChange={handleFilePick}
                        disabled={uploading}
                    />
                    <div className="flex flex-col items-center gap-2">
                        <div className="h-10 w-10 rounded-full bg-white dark:bg-[#161b22] flex items-center justify-center">
                            <FilePlus className="h-5 w-5 text-emerald-500" />
                        </div>
                        <p className="text-[12px] font-bold text-slate-900 dark:text-white">
                            {stagedFiles.length > 0
                                ? `${stagedFiles.length} file${stagedFiles.length === 1 ? "" : "s"} selected`
                                : "Tap to select PDF files"}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                            PDF only · max 50 MB per file
                        </p>
                    </div>
                </label>

                {uploadProgress !== null && (
                    <div className="rounded-xl bg-emerald-50 dark:bg-emerald-400/10 p-3">
                        <div className="flex justify-between items-center mb-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 animate-pulse">
                                Uploading to cloud…
                            </span>
                            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                                {(() => {
                                    const totalSize =
                                        stagedFiles.reduce((s, f) => s + f.size, 0) /
                                        (1024 * 1024);
                                    const uploaded = (uploadProgress / 100) * totalSize;
                                    return `${uploaded.toFixed(1)} / ${totalSize.toFixed(1)} MB · ${Math.round(uploadProgress)}%`;
                                })()}
                            </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-emerald-100 dark:bg-emerald-400/20 overflow-hidden">
                            <div
                                className="h-full bg-emerald-600 rounded-full transition-all"
                                style={{ width: `${uploadProgress}%` }}
                            />
                        </div>
                    </div>
                )}

                <div className="flex items-center gap-2">
                    {uploading ? (
                        <button
                            onClick={onCancelUpload}
                            className="flex-1 h-10 rounded-xl bg-rose-600 text-white text-sm font-bold active:scale-[0.97] transition-transform flex items-center justify-center gap-1.5"
                            style={{ touchAction: "manipulation" }}
                        >
                            <XCircle className="h-4 w-4" />
                            Stop &amp; cancel
                        </button>
                    ) : (
                        <button
                            onClick={() => onSubmit(stagedFiles)}
                            disabled={stagedFiles.length === 0}
                            className="flex-1 h-10 rounded-xl bg-emerald-600 text-white text-sm font-bold active:scale-[0.97] transition-transform disabled:opacity-50 disabled:active:scale-100 flex items-center justify-center gap-1.5"
                            style={{ touchAction: "manipulation" }}
                        >
                            <CheckCircle2 className="h-4 w-4" />
                            Complete submission
                        </button>
                    )}
                </div>
            </div>
        </CenteredModal>
    );
}