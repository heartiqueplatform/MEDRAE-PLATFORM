// src/components/challenge/PlayerRow.tsx

import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FollowButton } from "@/components/FollowButton";

interface PlayerRowProps {
    p: any;
    onSelectUser: (userId: string) => void;
    togglePin: (userId: string) => void;
    sendChallenge: (userId: string) => void;
}

export function PlayerRow({ p, onSelectUser, togglePin, sendChallenge }: PlayerRowProps) {
    return (
        <div
            className="group px-3 py-2.5
       transition-colors duration-150
       hover:bg-slate-50 dark:hover:bg-white/5
       sm:flex sm:items-center sm:gap-3"
        >
            {/* Top (phone) / left (desktop): avatar + name */}
            <div className="flex items-start gap-3 sm:flex-1 sm:min-w-0 sm:items-center">
                <button
                    onClick={() => onSelectUser(p.user_id)}
                    className="relative shrink-0 active:scale-95 transition-transform"
                    style={{ touchAction: "manipulation" }}
                >
                    <div className="w-16 h-16 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                        {p.avatar_url ? (
                            <img
                                src={p.avatar_url}
                                className="w-full h-full object-cover"
                                alt={p.name}
                                loading="lazy"
                            />
                        ) : (
                            <img
                                src="/pwa-512x512.png"
                                className="w-full h-full object-cover"
                                alt="Medrae Logo"
                            />
                        )}
                    </div>
                    {p.is_online && (
                        <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-500 rounded-full border-2 border-white dark:border-slate-900" />
                    )}
                    {p.is_pinned && (
                        <span className="absolute -top-1 -left-1 w-4 h-4 bg-amber-500 rounded-full flex items-center justify-center border-2 border-white dark:border-slate-900">
                            <Star size={8} className="text-white fill-white" />
                        </span>
                    )}
                </button>

                <button
                    onClick={() => onSelectUser(p.user_id)}
                    className="flex-1 min-w-0 text-left active:opacity-70 pt-0.5 sm:pt-0"
                    style={{ touchAction: "manipulation" }}
                >
                    <p className="font-semibold text-sm text-slate-900 dark:text-white truncate leading-tight">
                        {p.name || "Unknown User"}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate leading-tight mt-0.5">
                        @{p.username || "nurse"}
                    </p>
                    {p.is_same_school && (
                        <span className="inline-flex items-center gap-1 mt-0.5 text-[9px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                            Same campus
                        </span>
                    )}
                </button>
            </div>

            {/* Actions: below on phone, inline-right on desktop */}
            <div className="mt-2 flex items-center gap-2 pl-[60px] sm:mt-0 sm:pl-0 sm:flex-nowrap sm:shrink-0">
                <button
                    onClick={(e) => {
                        e.stopPropagation();
                        togglePin(p.user_id);
                    }}
                    className={`shrink-0 flex items-center justify-center gap-1.5 rounded-sm transition-colors active:scale-90
                    h-9 sm:h-8 px-3
                    ${p.is_pinned
                            ? "bg-amber-500/10 hover:bg-amber-500/15 text-amber-600 dark:text-amber-400"
                            : "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400"
                        }`}
                    style={{ touchAction: "manipulation" }}
                    title={p.is_pinned ? "Remove from favorites" : "Add to favorites"}
                    aria-pressed={!!p.is_pinned}
                    aria-label={p.is_pinned ? "Remove from favorites" : "Add to favorites"}
                >
                    <Star size={14} className={p.is_pinned ? "fill-current" : ""} />
                    <span className="text-[12px] sm:text-[11px] font-bold">
                        {p.is_pinned ? "Favorited" : "Favorite"}
                    </span>
                </button>

                <div className="shrink-0 [&_button]:h-9 sm:[&_button]:h-8 [&_button]:text-[12px] sm:[&_button]:text-[11px] [&_button]:rounded-sm">
                    <FollowButton targetUserId={p.user_id} size="sm" />
                </div>

                <Button
                    onClick={(e: React.MouseEvent) => {
                        e.stopPropagation();
                        e.preventDefault();
                        sendChallenge(p.user_id);
                    }}
                    size="sm"
                    className="shrink-0 h-9 sm:h-8 px-3 rounded-sm bg-blue-600 hover:bg-blue-700 text-white font-bold text-[12px] sm:text-[11px] transition-colors active:scale-95 shadow-none flex-1 sm:flex-none"
                    style={{ touchAction: "manipulation" }}
                >
                    Challenge Me
                </Button>
            </div>
        </div>
    );
}