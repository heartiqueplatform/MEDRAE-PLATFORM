// src/components/challenge/tabs/PinnedTab.tsx

import { Star, StarOff, Swords } from "lucide-react";
import { Button } from "@/components/ui/button";

interface PinnedTabProps {
    pinnedUsers: any[];
    onSelectUser: (userId: string) => void;
    togglePin: (userId: string) => void;
    sendChallenge: (userId: string) => void;
}

export function PinnedTab({ pinnedUsers, onSelectUser, togglePin, sendChallenge }: PinnedTabProps) {
    if (pinnedUsers.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-12 text-center space-y-3 opacity-50 px-2">
                <Star size={48} className="text-slate-300" />
                <p className="text-sm font-bold text-slate-400 uppercase tracking-widest">No Pinned Friends</p>
                <p className="text-xs text-slate-400">Pin your favorite peers for quick access</p>
            </div>
        );
    }

    return (
        <div className="flex flex-col">
            {pinnedUsers.map((p: any) => (
                <div
                    key={p.user_id}
                    className="group flex items-center gap-3 px-3 py-2.5
                               transition-colors duration-150
                               hover:bg-slate-50 dark:hover:bg-white/5"
                >
                    <button
                        onClick={() => onSelectUser(p.user_id)}
                        className="relative shrink-0 active:scale-95 transition-transform"
                        style={{ touchAction: "manipulation" }}
                    >
                        <div className="w-16 h-16 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 ring-2 ring-amber-400/60">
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
                            <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-emerald-500 rounded-full border-2 border-white dark:border-slate-900" />
                        )}
                        <span className="absolute -top-1 -left-1 w-4 h-4 bg-amber-500 rounded-full flex items-center justify-center border-2 border-white dark:border-slate-900">
                            <Star size={8} className="text-white fill-white" />
                        </span>
                    </button>

                    <button
                        onClick={() => onSelectUser(p.user_id)}
                        className="flex-1 min-w-0 text-left active:opacity-70"
                        style={{ touchAction: "manipulation" }}
                    >
                        <p className="font-semibold text-sm text-slate-900 dark:text-white truncate leading-tight">
                            {p.name || "Unknown User"}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate leading-tight mt-0.5">
                            @{p.username || "nurse"}
                        </p>
                    </button>

                    <button
                        onClick={() => togglePin(p.user_id)}
                        className="shrink-0 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors active:scale-90"
                        style={{ touchAction: "manipulation" }}
                        title="Unpin user"
                    >
                        <StarOff size={14} className="text-slate-300" />
                    </button>

                    <Button
                        onClick={(e: React.MouseEvent) => {
                            e.stopPropagation();
                            e.preventDefault();
                            sendChallenge(p.user_id);
                        }}
                        size="sm"
                        className="shrink-0 h-8 px-3 rounded-full bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] transition-colors active:scale-95 shadow-none"
                        style={{ touchAction: "manipulation" }}
                    >
                        <Swords size={12} className="mr-1" />
                        Challenge
                    </Button>
                </div>
            ))}
        </div>
    );
}