// src/components/challenge/tabs/FindTab.tsx

import { useCallback, useRef } from "react";
import { Search, Users, Send, WifiOff } from "lucide-react";
import { PlayerRowSkeleton } from "../PlayerRowSkeleton";
import { PlayerRow } from "../PlayerRow";

interface FindTabProps {
    search: string;
    setSearch: (s: string) => void;
    loading: boolean;
    filteredPlayers: any[];
    inviteCards: any[];
    handleInvite: (type: string) => void;
    onUpdateList: () => void;
    isUpdating: boolean;
    isOnline?: boolean;
    onSelectUser: (userId: string) => void;
    togglePin: (userId: string) => void;
    sendChallenge: (userId: string) => void;

    /**
     * Which list this tab is rendering.
     *   "find"      → people you do NOT follow (the default Find tab).
     *   "following" → people you DO follow (the new top-level Following tab).
     * Used only for the empty-state copy — the list itself is passed in
     * via `filteredPlayers`.
     */
    listKind?: "find" | "following";
}

export function FindTab({
    search,
    setSearch,
    loading,
    filteredPlayers,
    inviteCards,
    handleInvite,
    onUpdateList,
    isUpdating,
    isOnline = true,
    onSelectUser,
    togglePin,
    sendChallenge,
    listKind = "find",
}: FindTabProps) {
    const searchDebounceRef = useRef<NodeJS.Timeout>();

    const handleSearchChange = useCallback(
        (value: string) => {
            if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
            searchDebounceRef.current = setTimeout(() => {
                setSearch(value);
                if (!value.trim()) setSearch("");
            }, 300);
        },
        [setSearch]
    );

    const isFollowingTab = listKind === "following";

    return (
        <div className="w-full">
            {!isOnline && (
                <div className="mx-2 mb-2 rounded-xl bg-amber-50 dark:bg-amber-400/10 border border-amber-200/60 dark:border-amber-400/20 px-3 py-2 flex items-center gap-2">
                    <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                        Offline — showing cached players. Reconnect to update.
                    </p>
                </div>
            )}

            <div className="relative w-full group px-2 mb-1">
                <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
                <input
                    defaultValue={search}
                    onChange={(e) => handleSearchChange(e.target.value)}
                    placeholder={isFollowingTab ? "Search following..." : "Search peers..."}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-100 dark:bg-muted/30 border-none text-sm focus:ring-2 focus:ring-blue-500/50 transition-all outline-none"
                />
            </div>

            <div className="w-full">
                {loading ? (
                    <PlayerRowSkeleton count={6} />
                ) : filteredPlayers.length === 0 && inviteCards.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center space-y-3 opacity-50 w-full px-2">
                        <Users size={48} className="text-slate-300" />
                        <p className="text-sm font-bold text-slate-400 uppercase tracking-widest">
                            {isFollowingTab ? "Not Following Anyone Yet" : "No Players Found"}
                        </p>
                        <p className="text-xs text-slate-400">
                            {isFollowingTab
                                ? "Follow people from the Find tab to see them here"
                                : 'Tap "Update" to refresh the player directory'}
                        </p>
                    </div>
                ) : (
                    <div className="flex flex-col divide-y divide-slate-100 dark:divide-white/5">
                        {inviteCards.map((card) => (
                            <div
                                key={card.id}
                                className="flex items-center gap-3 px-3 py-2.5 transition-colors duration-150 hover:bg-slate-50 dark:hover:bg-white/5"
                            >
                                <button
                                    onClick={() => handleInvite(card.type)}
                                    className="flex items-center gap-3 flex-1 min-w-0 text-left active:opacity-70"
                                    style={{ touchAction: "manipulation" }}
                                >
                                    <div className="relative shrink-0">
                                        <div className="w-16 h-16 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center">
                                            <Send size={20} className="text-white rotate-[-20deg]" />
                                        </div>
                                        <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-emerald-500 rounded-full border-2 border-white dark:border-slate-900 animate-pulse" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="font-semibold text-sm text-slate-900 dark:text-white truncate leading-tight">
                                            {card.name}
                                        </p>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate leading-tight mt-0.5">
                                            Strengthen the network • Free
                                        </p>
                                    </div>
                                </button>

                                <button
                                    onClick={() => handleInvite(card.type)}
                                    className="shrink-0 text-[11px] font-bold text-blue-600 dark:text-blue-400 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-500/10 active:scale-95 transition-transform"
                                    style={{ touchAction: "manipulation" }}
                                >
                                    Invite
                                </button>

                                <button
                                    onClick={onUpdateList}
                                    disabled={isUpdating || !isOnline}
                                    className={`shrink-0 flex items-center justify-center h-8 px-3 rounded-xl
                text-[11px] font-bold transition-all active:scale-95
                ${isUpdating || !isOnline
                                            ? "bg-blue-400/60 text-white cursor-not-allowed"
                                            : "bg-blue-600 hover:bg-blue-700 text-white"
                                        }`}
                                    style={{ touchAction: "manipulation" }}
                                    title="Refresh player list"
                                >
                                    <span>{isUpdating ? "Updating..." : "Update"}</span>
                                </button>
                            </div>
                        ))}

                        {filteredPlayers.map((p: any) => (
                            <PlayerRow
                                key={p.user_id}
                                p={p}
                                onSelectUser={onSelectUser}
                                togglePin={togglePin}
                                sendChallenge={sendChallenge}
                            />
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}