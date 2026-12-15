// src/components/resources/ResourceCard.tsx
//
// Uploader chip: UserAvatar (image if any, else initials on deterministic
// colour) → uploader's name (capitalised, slate meta colour) → institution.
// Chip hidden if no real name and no avatar (no "User" placeholder).
// Tapping opens UserProfileModal for that uploader.

import React from "react";
import { CardDescription, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/ui/Avatar";
import {
    Calendar,
    CloudCheck,
    Download,
    DownloadCloud,
    Eye,
    Heart,
    Lock,
    Sparkles,
    Trash2,
    Video,
    Link as LinkIcon,
    FileText,
} from "lucide-react";
import { themeForBlock } from "./types";

function TypeIcon({ type }: { type: string }) {
    if (type === "pdf") {
        return (
            <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 640 640"
                className="h-8 w-8 text-blue"
                fill="currentColor"
            >
                <path d="M128 64C92.7 64 64 92.7 64 128L64 512C64 547.3 92.7 576 128 576L208 576L208 464C208 428.7 236.7 400 272 400L448 400L448 234.5C448 217.5 441.3 201.2 429.3 189.2L322.7 82.7C310.7 70.7 294.5 64 277.5 64L128 64zM389.5 240L296 240C282.7 240 272 229.3 272 216L272 122.5L389.5 240zM272 444C261 444 252 453 252 464L252 592C252 603 261 612 272 612C283 612 292 603 292 592L292 564L304 564C337.1 564 364 537.1 364 504C364 470.9 337.1 444 304 444L272 444zM304 524L292 524L292 484L304 484C315 484 324 493 324 504C324 515 315 524 304 524zM400 444C389 444 380 453 380 464L380 592C380 603 389 612 400 612L432 612C460.7 612 484 588.7 484 560L484 496C484 467.3 460.7 444 432 444L400 444zM420 572L420 484L432 484C438.6 484 444 489.4 444 496L444 560C444 566.6 438.6 572 432 572L420 572zM508 464L508 592C508 603 517 612 528 612C539 612 548 603 548 592L548 548L576 548C587 548 596 539 596 528C596 517 587 508 576 508L548 508L548 484L576 484C587 484 596 475 596 464C596 453 587 444 576 444L528 444C517 444 508 453 508 464z" />
            </svg>
        );
    }
    if (type === "video") return <Video className="h-4 w-4" />;
    if (type === "link") return <LinkIcon className="h-4 w-4" />;
    return <FileText className="h-4 w-4" />;
}

function typeColor(type: string): string {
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

export type ResourceCardProps = {
    note: any;
    index: number;
    isPremium: boolean;
    uploadingId: string | null;
    isOfflineCached: boolean;
    viewCount: number;
    likeCount: number;
    isLiked: boolean;
    isOwner: boolean;
    searchTerm: string;
    onOpenDetails: (note: any) => void;
    onOpenUploader: (uploaderId: string) => void;
    onView: (note: any) => void;
    onDownload: (note: any) => void;
    onToggleLike: (noteId: string) => void;
    onDelete: (note: any) => void;
};

export const ResourceCard = React.memo(function ResourceCard({
    note,
    isPremium,
    uploadingId,
    isOfflineCached,
    viewCount,
    likeCount,
    isLiked,
    isOwner,
    searchTerm,
    onOpenDetails,
    onOpenUploader,
    onView,
    onDownload,
    onToggleLike,
    onDelete,
}: ResourceCardProps) {
    const theme = themeForBlock(note.block);
    const isBusy = uploadingId === note.id;
    const isSearching = searchTerm.trim().length > 0;

    const uploaderId: string | null = note.uploaded_by ?? null;
    const uploaderName: string | null = note.uploader_name ?? null;
    const uploaderAvatar: string | null = note.uploader_avatar ?? null;
    const uploaderInstitution: string | null = note.uploader_institution ?? null;

    const showChip = !!(uploaderName || uploaderAvatar);

    return (
        <div
            className={`group relative flex flex-col justify-between transition-all duration-300 border-0 border-b rounded-xl ${theme.cardBg} ${theme.cardBorder} ${theme.cardHoverBorder} overflow-hidden cursor-pointer`}
            onClick={() => onOpenDetails(note)}
        >
            <div className="p-3 md:p-5 pb-1 md:pb-2 sm:pl-4 md:pl-6">
                <div className="space-y-2 md:space-y-3">
                    <div className="flex items-start justify-between">
                        <div className="flex items-center gap-1.5 md:gap-2 flex-wrap">
                            <div
                                className={`p-1.5 md:p-2 rounded-lg md:rounded-xl ${theme.iconBg} ${theme.iconColor} transition-colors`}
                            >
                                <TypeIcon type={note.file_type} />
                            </div>
                            <Badge
                                className={`${typeColor(note.file_type)} border-none font-bold text-[8px] md:text-[10px] tracking-widest px-1.5 md:px-2`}
                            >
                                {note.file_type?.toUpperCase() || "PDF"}
                            </Badge>
                            {note.block && (
                                <span
                                    className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[8px] md:text-[10px] font-bold uppercase tracking-wider ${theme.badgeBg} ${theme.badgeText}`}
                                >
                                    {note.block}
                                </span>
                            )}
                        </div>
                        {isOfflineCached && (
                            <div className="flex items-center gap-1 text-[8px] md:text-[10px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 px-1.5 md:px-2 py-0.5 md:py-1 rounded-lg">
                                <CloudCheck className="w-2 h-2 md:w-3 md:h-3" /> PRESERVED
                            </div>
                        )}
                    </div>

                    <div className="space-y-0.5 md:space-y-1">
                        <CardTitle className="text-base md:text-lg font-bold leading-snug text-gray-900 dark:text-gray-100 group-hover:text-blue-600 transition-colors line-clamp-2 min-h-[2.5rem] md:min-h-[3rem]">
                            {note.title}
                        </CardTitle>
                        <CardDescription className="text-xs md:text-sm font-medium text-gray-500 dark:text-gray-400 line-clamp-2 leading-relaxed">
                            {note.description || "No description provided"}
                        </CardDescription>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 md:gap-2 pt-0.5 md:pt-1">
                        <span className="text-[8px] md:text-[10px] font-bold text-gray-400 uppercase tracking-tighter flex items-center gap-0.5 md:gap-1">
                            <Calendar className="w-2 h-2 md:w-3 md:h-3" />
                            {new Date(note.created_at).toLocaleDateString(undefined, {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                            })}
                        </span>
                        {note.is_featured && (
                            <span className="text-[7px] md:text-[10px] font-bold text-amber-600 bg-amber-50 dark:bg-amber-900/20 px-1 md:px-2 py-0.5 rounded-md flex items-center gap-0.5 md:gap-1">
                                <Sparkles className="w-2 h-2 md:w-3 md:h-3" /> Featured
                            </span>
                        )}
                        {note.download_count > 0 && (
                            <span className="text-[8px] md:text-[10px] font-bold text-gray-400 flex items-center gap-0.5 md:gap-1">
                                <Download className="w-2 h-2 md:w-3 md:h-3" />{" "}
                                {note.download_count}
                            </span>
                        )}
                    </div>

                    {showChip && (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                if (uploaderId) onOpenUploader(uploaderId);
                            }}
                            className="flex items-center gap-1.5 max-w-full text-left active:scale-[0.97] transition-transform mt-0.5"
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
            </div>

            <div className="p-3 md:p-5 pt-1 md:pt-2 space-y-3 md:space-y-5">
                <div className="flex flex-wrap items-center gap-1.5 md:gap-2 border-t border-gray-50 dark:border-gray-900 pt-2 md:pt-4">
                    {note.file_type === "pdf" && (
                        <>
                            <Button
                                size="sm"
                                variant="secondary"
                                disabled={isBusy}
                                className="rounded-md md:rounded-xl font-bold gap-1 md:gap-2 bg-purple-50 text-purple-700 hover:bg-purple-100 dark:bg-purple-900/20 dark:text-purple-400 transition-all active:scale-95 border-none text-[10px] md:text-sm h-7 md:h-9 px-2 md:px-3 disabled:opacity-50 disabled:active:scale-100"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onView(note);
                                }}
                            >
                                {isBusy ? (
                                    <>
                                        <span className="animate-spin rounded-full h-3 w-3 border-b-2 border-purple-700" />
                                        Loading…
                                    </>
                                ) : (
                                    <>
                                        {!isPremium && <Lock className="h-2 w-2 md:h-3 md:w-3" />}
                                        <Eye className="h-3 w-3 md:h-4 md:w-4" /> View
                                    </>
                                )}
                            </Button>
                            <Button
                                size="sm"
                                variant="secondary"
                                disabled={isBusy}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onDownload(note);
                                }}
                                className="rounded-md md:rounded-xl font-bold gap-1 md:gap-2 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-900/20 dark:text-blue-400 transition-all active:scale-95 border-none text-[10px] md:text-sm h-7 md:h-9 px-2 md:px-3 disabled:opacity-50 disabled:active:scale-100"
                            >
                                {isBusy ? (
                                    <>
                                        <span className="animate-spin rounded-full h-3 w-3 border-b-2 border-blue-700" />
                                        Saving…
                                    </>
                                ) : (
                                    <>
                                        {!isPremium && <Lock className="h-2 w-2 md:h-3 md:w-3" />}
                                        <DownloadCloud className="h-3 w-3 md:h-4 md:w-4" /> Cache
                                    </>
                                )}
                            </Button>
                        </>
                    )}
                    {isOwner && (
                        <Button
                            size="sm"
                            variant="ghost"
                            className="rounded-md md:rounded-xl p-1.5 md:p-2 text-red-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20 transition-all ml-auto h-7 md:h-9"
                            onClick={(e) => {
                                e.stopPropagation();
                                onDelete(note);
                            }}
                        >
                            <Trash2 className="h-3 w-3 md:h-4 md:w-4" />
                        </Button>
                    )}
                </div>
                <div
                    className={`flex items-center justify-between p-2 md:p-3 rounded-lg md:rounded-2xl border ${theme.footerBg} ${theme.footerBorder}`}
                >
                    <div className="flex items-center gap-2 md:gap-4">
                        <div className="flex items-center gap-1 group/stat">
                            <div className="p-1 bg-white dark:bg-gray-800 rounded shadow-sm">
                                <Eye className="h-2.5 w-2.5 md:h-3.5 md:w-3.5 text-blue-500" />
                            </div>
                            <span className="text-[10px] md:text-xs font-bold text-gray-700 dark:text-gray-300">
                                {viewCount}
                            </span>
                        </div>
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                onToggleLike(note.id);
                            }}
                            className="flex items-center gap-1 group/like transition-transform active:scale-125"
                        >
                            <div
                                className={`p-1 rounded shadow-sm transition-colors ${isLiked
                                    ? "bg-red-50 dark:bg-red-900/30"
                                    : "bg-white dark:bg-gray-800"
                                    }`}
                            >
                                <Heart
                                    className={`h-2.5 w-2.5 md:h-3.5 md:w-3.5 ${isLiked ? "text-red-500 fill-current" : "text-gray-400"
                                        }`}
                                />
                            </div>
                            <span
                                className={`text-[10px] md:text-xs font-bold ${isLiked
                                    ? "text-red-500"
                                    : "text-gray-700 dark:text-gray-300"
                                    }`}
                            >
                                {likeCount}
                            </span>
                        </button>
                    </div>
                    <div
                        className={`text-[7px] md:text-[9px] font-bold uppercase tracking-widest ${theme.badgeText}`}
                    >
                        {isSearching && note.course ? note.course : "Library"}
                    </div>
                </div>
            </div>
        </div>
    );
});

export { typeColor as getTypeColor };