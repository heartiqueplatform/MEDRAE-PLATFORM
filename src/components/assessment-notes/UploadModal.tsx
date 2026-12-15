// src/components/assessment-notes/UploadModal.tsx
//
// Upload form modal. Same behavior as the original inline form:
// single file, Cloudinary upload. Uses CenteredModal with locked={uploading}.

import React from "react";
import { CenteredModal } from "@/components/ui/CenteredModal";
import { Input } from "@/components/ui/input";
import { UploadCloud } from "lucide-react";
import { SECTIONS } from "./types";

export type UploadFormValues = {
    selectedFile: File | null;
    selectedBlock: string;
    selectedSubcategory: string;
};

export type UploadModalProps = {
    open: boolean;
    onClose: () => void;
    uploading: boolean;
    uploadProgress: number | null;
    selectedFile: File | null;
    selectedBlock: string;
    selectedSubcategory: string;
    setSelectedFile: (f: File | null) => void;
    setSelectedBlock: (b: string) => void;
    setSelectedSubcategory: (s: string) => void;
    onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
};

export function UploadModal({
    open,
    onClose,
    uploading,
    uploadProgress,
    selectedFile,
    selectedBlock,
    selectedSubcategory,
    setSelectedFile,
    setSelectedBlock,
    setSelectedSubcategory,
    onSubmit,
}: UploadModalProps) {
    return (
        <CenteredModal
            open={open}
            onClose={onClose}
            title="Upload assessment note"
            subtitle="Share a guide, case study, or research resource"
            maxWidthClass="max-w-2xl"
            maxHeight="92vh"
            locked={uploading}
        >
            <form onSubmit={onSubmit} className="p-4 space-y-3">
                <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
                    <Input
                        name="title"
                        placeholder="Title *"
                        required
                        className="h-10 rounded-xl border-0 text-sm bg-slate-50 dark:bg-[#0d1117] focus-visible:ring-2 focus-visible:ring-blue-500/40"
                    />
                    <Input
                        name="description"
                        placeholder="Short description"
                        className="h-10 rounded-xl border-0 text-sm bg-slate-50 dark:bg-[#0d1117] focus-visible:ring-2 focus-visible:ring-blue-500/40"
                    />
                    <Input
                        name="course"
                        placeholder="Course *"
                        required
                        className="h-10 rounded-xl border-0 text-sm bg-slate-50 dark:bg-[#0d1117] focus-visible:ring-2 focus-visible:ring-blue-500/40"
                    />
                    <Input
                        name="institution"
                        placeholder="Institution *"
                        required
                        className="h-10 rounded-xl border-0 text-sm bg-slate-50 dark:bg-[#0d1117] focus-visible:ring-2 focus-visible:ring-blue-500/40"
                    />
                    <Input
                        name="unit"
                        placeholder="Unit *"
                        required
                        className="h-10 rounded-xl border-0 text-sm bg-slate-50 dark:bg-[#0d1117] focus-visible:ring-2 focus-visible:ring-blue-500/40"
                    />
                    <Input
                        name="category"
                        placeholder="Category *"
                        required
                        className="h-10 rounded-xl border-0 text-sm bg-slate-50 dark:bg-[#0d1117] focus-visible:ring-2 focus-visible:ring-blue-500/40"
                    />

                    <select
                        value={selectedBlock}
                        onChange={(e) => {
                            setSelectedBlock(e.target.value);
                            setSelectedSubcategory("");
                        }}
                        required
                        className="h-10 rounded-xl border-0 text-sm bg-slate-50 dark:bg-[#0d1117] px-3 outline-none cursor-pointer focus:ring-2 focus:ring-blue-500/40"
                    >
                        <option value="">Select block *</option>
                        {SECTIONS.map((s) => (
                            <option key={s.title} value={s.title}>
                                {s.title}
                            </option>
                        ))}
                    </select>

                    <select
                        value={selectedSubcategory}
                        onChange={(e) => setSelectedSubcategory(e.target.value)}
                        required
                        disabled={!selectedBlock}
                        className="h-10 rounded-xl border-0 text-sm bg-slate-50 dark:bg-[#0d1117] px-3 outline-none cursor-pointer focus:ring-2 focus:ring-blue-500/40 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <option value="">Select subcategory *</option>
                        {SECTIONS.find((s) => s.title === selectedBlock)?.subcategories.map(
                            (sub) => (
                                <option key={sub} value={sub}>
                                    {sub}
                                </option>
                            ),
                        )}
                    </select>
                </div>

                <Input
                    type="file"
                    name="file"
                    required
                    className="h-10 rounded-xl border-0 text-sm bg-slate-50 dark:bg-[#0d1117] file:mr-3 file:h-8 file:rounded-lg file:border-0 file:bg-slate-200 dark:file:bg-white/[0.1] file:text-slate-700 dark:file:text-slate-200 file:text-xs file:font-bold file:px-3 focus-visible:ring-2 focus-visible:ring-blue-500/40"
                    onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        setSelectedFile(file);
                    }}
                />

                {uploadProgress !== null && selectedFile && (
                    <div className="rounded-xl bg-blue-50 dark:bg-blue-400/10 p-3 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-bold">
                            <span className="text-blue-700 dark:text-blue-400 tabular-nums">
                                {uploadProgress}%
                            </span>
                            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                                {((selectedFile.size * (uploadProgress / 100)) / (1024 * 1024)).toFixed(2)}{" "}
                                MB / {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                            </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-blue-100 dark:bg-blue-400/20 overflow-hidden">
                            <div
                                className="h-full bg-blue-600 rounded-full transition-all duration-300"
                                style={{ width: `${uploadProgress}%` }}
                            />
                        </div>
                    </div>
                )}

                <button
                    type="submit"
                    disabled={uploading}
                    className="w-full h-10 rounded-xl bg-blue-600 text-white text-sm font-bold flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform disabled:opacity-50 disabled:active:scale-100"
                    style={{ touchAction: "manipulation" }}
                >
                    <UploadCloud className="h-4 w-4" />
                    {uploading ? "Uploading…" : "Upload note"}
                </button>
            </form>
        </CenteredModal>
    );
}