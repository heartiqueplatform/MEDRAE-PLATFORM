// src/components/flashcard/FlashcardFooter.tsx
import { memo } from "react";
import { ThumbsUp, Bookmark, Eye, Flag } from "lucide-react";

export const FlashcardFooter = memo(function FlashcardFooter({
    views, likes, saves, saved, liked, reported, themePrimary,
    onSave, onLike, onReport,
}: {
    views: number;
    likes: number;
    saves: number;
    saved: boolean;
    liked: boolean;
    reported: boolean;
    themePrimary: string;
    onSave: () => void;
    onLike: () => void;
    onReport: () => void;
}) {
    const base =
        "flex items-center justify-center gap-1.5 h-9 px-3 rounded-full " +
        "text-[11px] font-bold whitespace-nowrap transition-transform active:scale-[0.97]";

    const idleBg = "bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200";

    return (
        <div className="flex items-center justify-between gap-2 w-full">
            <div className="flex items-center gap-1.5">
                <button
                    onClick={onLike}
                    className={`${base} ${liked ? "" : idleBg}`}
                    style={liked ? { background: themePrimary, color: "#fff" } : undefined}
                    aria-label="Like"
                >
                    <ThumbsUp size={14} fill={liked ? "currentColor" : "none"} />
                    <span className="tabular-nums">{likes}</span>
                </button>

                <button
                    onClick={onSave}
                    className={`${base} ${saved ? "" : idleBg}`}
                    style={saved ? { background: "#f59e0b", color: "#fff" } : undefined}
                    aria-label="Save"
                >
                    <Bookmark size={14} fill={saved ? "currentColor" : "none"} />
                    <span className="tabular-nums">{saves}</span>
                </button>

                <button
                    onClick={onReport}
                    className={`${base} ${reported ? "" : idleBg}`}
                    style={reported ? { background: "#e11d48", color: "#fff" } : undefined}
                    aria-label="Report"
                >
                    <Flag size={14} fill={reported ? "currentColor" : "none"} />
                </button>
            </div>

            <div className="flex items-center gap-1.5 px-3 h-9 rounded-full bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200">
                <Eye className="w-3.5 h-3.5" />
                <span className="text-[11px] font-bold tabular-nums">{views}</span>
            </div>
        </div>
    );
});