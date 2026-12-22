// src/components/MicroCase/MicroCaseFooter.tsx
import { memo } from "react";
import { ThumbsUp, Bookmark, Flag, Eye } from "lucide-react";

export const MicroCaseFooter = memo(function MicroCaseFooter({
    views, likes, saves, reports,
    liked, saved, reported,
    onLike, onSave, onReport,
}: {
    views: number;
    likes: number;
    saves: number;
    reports: number;
    liked: boolean;
    saved: boolean;
    reported: boolean;
    onLike: () => void;
    onSave: () => void;
    onReport: () => void;
}) {
    const base =
        "flex items-center justify-center gap-1 sm:gap-1.5 h-9 px-2 sm:px-3 " +
        "rounded-full transition-all active:scale-95 text-[11px] sm:text-xs font-bold whitespace-nowrap";
    const idle = "bg-gray-100 dark:bg-[#161b22] text-gray-600 dark:text-[#8b949e] hover:bg-gray-200 dark:hover:bg-[#21262d]";

    return (
        <div className="pt-2 flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1 sm:gap-2 flex-1 min-w-0">
                <button
                    onClick={onLike}
                    className={`${base} ${liked ? "bg-blue-500 text-white" : idle}`}
                    aria-label="Like"
                >
                    <ThumbsUp size={14} fill={liked ? "currentColor" : "none"} />
                    <span className="tabular-nums">{likes}</span>
                </button>

                <button
                    onClick={onSave}
                    className={`${base} ${saved ? "bg-green-500 text-white" : idle}`}
                    aria-label="Save"
                >
                    <Bookmark size={14} fill={saved ? "currentColor" : "none"} />
                    <span className="tabular-nums">{saves}</span>
                </button>

                <button
                    onClick={onReport}
                    title={reported ? "View Report Reason" : "Report Issue"}
                    className={`${base} ${reported ? "bg-rose-500 text-white" : `${idle} hover:bg-rose-50 dark:hover:bg-[#241012] hover:text-rose-500`}`}
                    aria-label="Report"
                >
                    <Flag size={14} fill={reported ? "currentColor" : "none"} />
                    <span className="tabular-nums">{reports}</span>
                </button>
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 h-9 bg-slate-100 dark:bg-[#161b22] rounded-full flex-shrink-0">
                <Eye className="w-3.5 h-3.5 text-blue-500" />
                <span className="text-[11px] sm:text-xs text-slate-700 dark:text-[#e6edf3] font-bold tabular-nums">
                    {views}
                </span>
            </div>
        </div>
    );
});