// src/components/assessment-notes/DetailsOverlay.tsx
import React from "react";
import { CenteredModal } from "@/components/ui/CenteredModal";
import { Badge } from "@/components/ui/badge";
import { Download, Eye, Heart, Info, Lock } from "lucide-react";
import { getTypeColor } from "./AssessmentNoteCard";

function DetailField({ label, value }: { label: string; value: string }) {
    return (
        <div className="space-y-0.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {label}
            </p>
            <p className="text-[12px] font-bold text-slate-900 dark:text-white break-words">
                {value}
            </p>
        </div>
    );
}

export type DetailsOverlayProps = {
    note: any | null;
    onClose: () => void;
    isPremium: boolean;
    isBusy: boolean;
    viewCount: number;
    likeCount: number;
    isLiked: boolean;
    isOfflineCached: boolean;
    onView: (note: any) => void;
    onDownload: (note: any) => void;
    onToggleLike: (noteId: string) => void;
};

export function DetailsOverlay({
    note,
    onClose,
    isPremium,
    isBusy,
    viewCount,
    likeCount,
    isLiked,
    isOfflineCached,
    onView,
    onDownload,
    onToggleLike,
}: DetailsOverlayProps) {
    return (
        <CenteredModal
            open={!!note}
            onClose={onClose}
            title={note?.title || "Resource"}
            subtitle={note?.file_type?.toUpperCase() || "Details"}
            maxWidthClass="max-w-lg"
            maxHeight="85vh"
        >
            {note && (
                <div className="px-4 pb-4 space-y-4">
                    {note.description && (
                        <div className="space-y-1">
                            <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                                <Info className="h-3 w-3" />
                                Description
                            </h4>
                            <p className="text-[12px] text-slate-700 dark:text-slate-300 leading-relaxed">
                                {note.description}
                            </p>
                        </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                        {note.course && <DetailField label="Course" value={note.course} />}
                        {note.institution && (
                            <DetailField label="Institution" value={note.institution} />
                        )}
                        {note.unit && <DetailField label="Unit" value={note.unit} />}
                        {note.category && (
                            <DetailField label="Category" value={note.category} />
                        )}
                        {note.block && <DetailField label="Block" value={note.block} />}
                        {note.sub_category && (
                            <DetailField label="Subcategory" value={note.sub_category} />
                        )}
                        {note.usage_type && (
                            <DetailField label="Usage type" value={note.usage_type} />
                        )}
                        <div className="space-y-0.5">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                File type
                            </p>
                            <Badge className={getTypeColor(note.file_type)}>
                                {note.file_type?.toUpperCase() || "PDF"}
                            </Badge>
                        </div>
                        <DetailField
                            label="Uploaded"
                            value={new Date(note.created_at).toLocaleDateString(undefined, {
                                year: "numeric",
                                month: "short",
                                day: "numeric",
                            })}
                        />
                        {note.download_count > 0 && (
                            <DetailField
                                label="Downloads"
                                value={String(note.download_count)}
                            />
                        )}
                        {note.tags && note.tags.length > 0 && (
                            <div className="space-y-1 col-span-full">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                    Tags
                                </p>
                                <div className="flex flex-wrap gap-1">
                                    {note.tags.map((tag: string, i: number) => (
                                        <span
                                            key={i}
                                            className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300"
                                        >
                                            #{tag}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-slate-200/60 dark:border-white/[0.06]">
                        <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-400">
                            <span className="flex items-center gap-1">
                                <Eye className="h-3.5 w-3.5" />
                                {viewCount} views
                            </span>
                            <button
                                className={`flex items-center gap-1 transition-colors ${isLiked
                                    ? "text-rose-500"
                                    : "text-slate-600 dark:text-slate-400"
                                    }`}
                                onClick={() => onToggleLike(note.id)}
                            >
                                <Heart
                                    className={`h-3.5 w-3.5 ${isLiked ? "fill-current" : ""}`}
                                />
                                {likeCount}
                            </button>
                            {note.download_count > 0 && (
                                <span className="flex items-center gap-1">
                                    <Download className="h-3.5 w-3.5" />
                                    {note.download_count}
                                </span>
                            )}
                        </div>
                        {isOfflineCached && (
                            <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold bg-emerald-50 dark:bg-emerald-400/10 text-emerald-600 dark:text-emerald-400">
                                Saved offline
                            </span>
                        )}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                        <button
                            onClick={() => {
                                if (isBusy) return;
                                onView(note);
                                onClose();
                            }}
                            disabled={isBusy}
                            className="w-full sm:flex-1 h-10 rounded-xl bg-blue-600 text-white text-sm font-bold flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform disabled:opacity-50 disabled:active:scale-100"
                            style={{ touchAction: "manipulation" }}
                        >
                            {isBusy ? (
                                <>
                                    <span className="animate-spin rounded-full h-3.5 w-3.5 border-b-2 border-white" />
                                    Loading…
                                </>
                            ) : (
                                <>
                                    <Eye className="h-4 w-4" />
                                    View full document
                                </>
                            )}
                        </button>
                        <button
                            onClick={() => {
                                if (isBusy) return;
                                onDownload(note);
                                onClose();
                            }}
                            disabled={isBusy}
                            className="w-full sm:flex-1 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 text-sm font-bold flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform disabled:opacity-50 disabled:active:scale-100"
                            style={{ touchAction: "manipulation" }}
                        >
                            {isBusy ? (
                                <>
                                    <span className="animate-spin rounded-full h-3.5 w-3.5 border-b-2 border-slate-700 dark:border-slate-200" />
                                    Saving…
                                </>
                            ) : (
                                <>
                                    <Download className="h-4 w-4" />
                                    Save offline
                                </>
                            )}
                        </button>
                    </div>

                    {!isPremium && (
                        <div className="rounded-xl bg-amber-50 dark:bg-amber-400/10 p-3">
                            <p className="text-[11px] text-amber-700 dark:text-amber-300 flex items-start gap-1.5 leading-relaxed">
                                <Lock className="h-3 w-3 shrink-0 mt-0.5" />
                                This is a premium resource. Upgrade to view the full document.
                            </p>
                        </div>
                    )}
                </div>
            )}
        </CenteredModal>
    );
}