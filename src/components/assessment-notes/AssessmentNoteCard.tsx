// src/components/assessment-notes/AssessmentNoteCard.tsx
//
// Uploader chip: UserAvatar (image if any, else initials on deterministic
// colour) → real name (capitalised, slate meta colour) → institution.
// Chip hidden if no real name and no avatar (no "User" placeholder).
// Tapping opens UserProfileModal.

import React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/ui/avatar";
import {
    Calendar,
    CloudCheck,
    Download,
    Eye,
    FileText,
    Heart,
    Info,
    Link as LinkIcon,
    Lock,
    Trash2,
    Video,
} from "lucide-react";

function TypeIcon({ type }: { type: string }) {
    switch (type) {
        case "pdf":
            return <FileText className="h-4 w-4" />;
        case "video":
            return <Video className="h-4 w-4" />;
        case "link":
            return <LinkIcon className="h-4 w-4" />;
        default:
            return <FileText className="h-4 w-4" />;
    }
}

export function getTypeColor(type: string): string {
    switch (type) {
        case "pdf":
            return "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200";
        case "video":
            return "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200";
        case "link":
            return "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200";
        default:
            return "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200";
    }
}

/**
 * Capitalises the first letter of each word in the uploader's name.
 * "babay a.r birth injury" -> "Babay A.r Birth Injury".
 */
function capitalizeName(name: string): string {
    return name
        .split(" ")
        .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1) : w))
        .join(" ");
}

export type AssessmentNoteCardProps = {
    note: any;
    isPremium: boolean;
    downloadingId: string | null;
    isOfflineCached: boolean;
    viewCount: number;
    likeCount: number;
    isLiked: boolean;
    isOwner: boolean;
    onOpenDetails: (note: any) => void;
    onOpenUploader: (uploaderId: string) => void;
    onView: (note: any) => void;
    onDownload: (note: any) => void;
    onToggleLike: (noteId: string) => void;
    onDelete: (note: any) => void;
};

export const AssessmentNoteCard = React.memo(function AssessmentNoteCard({
    note,
    isPremium,
    downloadingId,
    isOfflineCached,
    viewCount,
    likeCount,
    isLiked,
    isOwner,
    onOpenDetails,
    onOpenUploader,
    onView,
    onDownload,
    onToggleLike,
    onDelete,
}: AssessmentNoteCardProps) {
    const isBusy = downloadingId === note.id;

    const uploaderId: string | null = note.uploaded_by ?? null;
    const uploaderName: string | null = note.uploader_name ?? null;
    const uploaderAvatar: string | null = note.uploader_avatar ?? null;
    const uploaderInstitution: string | null = note.uploader_institution ?? null;

    const showChip = !!(uploaderName || uploaderAvatar);

    return (
        <div
            className="flex flex-col overflow-hidden hover:shadow-md transition-all cursor-pointer border border-gray-100 dark:border-gray-800 sm:border sm:rounded-xl bg-white dark:bg-gray-800 rounded-xl p-3 md:p-4"
            onClick={() => onOpenDetails(note)}
        >
            <div className="pb-1 md:pb-2">
                <div className="flex items-start justify-between gap-1 md:gap-2">
                    <div className="flex items-center gap-1.5 md:gap-2 flex-wrap">
                        <div className="p-1 md:p-1.5 bg-gray-50 dark:bg-gray-900 rounded">
                            <TypeIcon type={note.file_type} />
                        </div>
                        <div className="text-sm md:text-base font-semibold line-clamp-1">
                            {note.title}
                        </div>
                    </div>
                    <Badge
                        className={`${getTypeColor(note.file_type)} text-[8px] md:text-[10px] px-1.5 md:px-2`}
                    >
                        {note.file_type?.toUpperCase() || "PDF"}
                    </Badge>
                </div>

                {note.description && (
                    <div className="text-[10px] md:text-xs text-muted-foreground line-clamp-2 md:line-clamp-3 mt-0.5 md:mt-1 leading-relaxed">
                        {note.description}
                    </div>
                )}

                <div className="flex items-center justify-between mt-1 md:mt-2">
                    <span className="text-[8px] md:text-xs text-muted-foreground flex items-center gap-0.5 md:gap-1">
                        <Calendar className="h-2.5 w-2.5 md:h-3 md:w-3" />
                        {new Date(note.created_at).toLocaleDateString()}
                    </span>
                    <div className="flex items-center gap-0.5 md:gap-1">
                        {isOfflineCached && (
                            <Badge
                                variant="outline"
                                className="text-[7px] md:text-[9px] flex items-center gap-0.5"
                            >
                                <CloudCheck className="h-2 w-2 md:h-2.5 md:w-2.5" /> Offline
                            </Badge>
                        )}
                        {!isPremium && (
                            <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200 text-[7px] md:text-[9px] flex items-center gap-0.5 px-1 md:px-1.5">
                                <Lock className="h-2 w-2 md:h-2.5 md:w-2.5" /> Premium
                            </Badge>
                        )}
                        {note.download_count > 0 && (
                            <span className="text-[7px] md:text-[9px] text-gray-400 flex items-center gap-0.5">
                                <Download className="h-2 w-2 md:h-2.5 md:w-2.5" />{" "}
                                {note.download_count}
                            </span>
                        )}
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-5 w-5 md:h-6 md:w-6 p-0 rounded-full"
                            onClick={(e) => {
                                e.stopPropagation();
                                onOpenDetails(note);
                            }}
                        >
                            <Info className="h-3 w-3 md:h-3.5 md:w-3.5" />
                        </Button>
                    </div>
                </div>

                {showChip && (
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            if (uploaderId) onOpenUploader(uploaderId);
                        }}
                        className="flex items-center gap-1.5 max-w-full text-left active:scale-[0.97] transition-transform mt-1.5 md:mt-2"
                        style={{ touchAction: "manipulation" }}
                        aria-label={
                            uploaderName
                                ? `View ${uploaderName}'s profile`
                                : "View uploader profile"
                        }
                    >
                        <UserAvatar
                            src={uploaderAvatar || undefined}
                            name={uploaderName || "Profile"}
                            size="xs"
                        />
                        <span className="min-w-0 flex-1">
                            {uploaderName && (
                                <span className="block text-[10px] md:text-[11px] font-bold text-slate-700 dark:text-slate-300 truncate leading-tight">
                                    {capitalizeName(uploaderName)}
                                </span>
                            )}
                            {uploaderInstitution && (
                                <span className="block text-[8px] md:text-[9px] font-semibold text-gray-500 dark:text-gray-400 truncate leading-tight">
                                    {uploaderInstitution}
                                </span>
                            )}
                        </span>
                    </button>
                )}
            </div>

            <div className="pt-1 md:pt-0 space-y-2 md:space-y-3">
                <div className="flex gap-1 md:gap-2 flex-wrap">
                    <Button
                        size="sm"
                        variant="ghost"
                        disabled={isBusy}
                        className="h-6 md:h-8 px-1.5 md:px-2 rounded-lg text-[9px] md:text-xs disabled:opacity-50"
                        onClick={(e) => {
                            e.stopPropagation();
                            onView(note);
                        }}
                    >
                        {isBusy ? (
                            <>
                                <span className="animate-spin rounded-full h-2.5 w-2.5 md:h-3 md:w-3 mr-0.5 md:mr-1 border-b-2 border-current" />
                                Loading…
                            </>
                        ) : (
                            <>
                                <Eye className="h-2.5 w-2.5 md:h-3.5 md:w-3.5 mr-0.5 md:mr-1" />
                                View
                            </>
                        )}
                    </Button>
                    <Button
                        size="sm"
                        variant="ghost"
                        disabled={isBusy}
                        className="h-6 md:h-8 px-1.5 md:px-2 rounded-lg text-[9px] md:text-xs disabled:opacity-50"
                        onClick={(e) => {
                            e.stopPropagation();
                            onDownload(note);
                        }}
                    >
                        {isBusy ? (
                            <>
                                <span className="animate-spin rounded-full h-2.5 w-2.5 md:h-3 md:w-3 mr-0.5 md:mr-1 border-b-2 border-current" />
                                Saving…
                            </>
                        ) : (
                            <>
                                <Download className="h-2.5 w-2.5 md:h-3.5 md:w-3.5 mr-0.5 md:mr-1" />
                                Cache
                            </>
                        )}
                    </Button>
                    {isOwner && (
                        <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 md:h-8 px-1.5 md:px-2 rounded text-red-500 hover:text-red-600 text-[9px] md:text-xs"
                            onClick={(e) => {
                                e.stopPropagation();
                                onDelete(note);
                            }}
                        >
                            <Trash2 className="h-2.5 w-2.5 md:h-3.5 md:w-3.5" />
                        </Button>
                    )}
                </div>

                <div className="flex justify-between items-center pt-1 md:pt-2 border-t border-gray-100 dark:border-gray-800">
                    <div className="flex items-center gap-1.5 md:gap-2 text-[9px] md:text-xs text-muted-foreground">
                        <Eye className="h-2.5 w-2.5 md:h-3.5 md:w-3.5" />
                        <span>{viewCount}</span>
                        {note.download_count > 0 && (
                            <>
                                <Download className="h-2.5 w-2.5 md:h-3.5 md:w-3.5 ml-0.5 md:ml-1" />
                                <span>{note.download_count}</span>
                            </>
                        )}
                    </div>
                    <button
                        className={`flex items-center gap-1 text-[9px] md:text-xs transition-colors ${isLiked ? "text-red-500" : "text-muted-foreground"
                            }`}
                        onClick={(e) => {
                            e.stopPropagation();
                            onToggleLike(note.id);
                        }}
                    >
                        <Heart
                            className={`h-2.5 w-2.5 md:h-3.5 md:w-3.5 ${isLiked ? "fill-current" : ""}`}
                        />
                        <span>{likeCount}</span>
                    </button>
                </div>
            </div>
        </div>
    );
});