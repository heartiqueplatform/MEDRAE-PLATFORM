// src/components/challenge/ChallengeTabs.tsx

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Users, Star, Inbox, Send, History, UserCheck } from "lucide-react";
import { FindTab } from "./tabs/FindTab";
import { PinnedTab } from "./tabs/PinnedTab";
import { IncomingTab } from "./tabs/IncomingTab";
import { SentTab } from "./tabs/SentTab";
import { CompletedTab } from "./tabs/CompletedTab";
import type { ChallengeTab } from "./types";

interface ChallengeTabsProps {
    incoming: any[];
    outgoing: any[];
    completed: any[];
    acceptChallenge: (challenge: any) => void;
    user: any;
    loading: boolean;
    search: string;
    setSearch: (s: string) => void;
    onlyOnline: boolean;
    setOnlyOnline: (b: boolean) => void;
    /** List for the currently-active list tab (Find or Following). */
    filteredPlayers: any[];
    /** List for the top-level Following tab (only people you follow). */
    followingPlayers: any[];
    sendChallenge: (userId: string) => void;
    inviteCards: any[];
    handleInvite: (type: string) => void;
    seenIncomingIds: Set<string>;
    setSeenIncomingIds: (fn: (prev: Set<string>) => Set<string>) => void;
    cancelChallenge: (challengeId: string) => void;
    unseenIncomingCount: number;
    pendingSentCount: number;
    pinnedUsers: any[];
    togglePin: (userId: string) => void;
    onUpdateList: () => void;
    isUpdating: boolean;
    isOnline?: boolean;
    onSelectUser: (userId: string) => void;
    initialTab?: ChallengeTab;
}

export function ChallengeTabs({
    incoming,
    outgoing,
    completed,
    acceptChallenge,
    user,
    loading,
    search,
    setSearch,
    onlyOnline,
    setOnlyOnline,
    filteredPlayers,
    followingPlayers,
    sendChallenge,
    inviteCards,
    handleInvite,
    seenIncomingIds,
    setSeenIncomingIds,
    cancelChallenge,
    unseenIncomingCount,
    pendingSentCount,
    pinnedUsers,
    togglePin,
    onUpdateList,
    isUpdating,
    isOnline = true,
    onSelectUser,
    initialTab = "find",
}: ChallengeTabsProps) {
    const [activeTab, setActiveTab] = useState<ChallengeTab>(initialTab);

    useEffect(() => {
        if (initialTab && initialTab !== activeTab) {
            setActiveTab(initialTab);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [initialTab]);

    const renderTabContent = () => {
        switch (activeTab) {
            case "find":
                return (
                    <FindTab
                        search={search}
                        setSearch={setSearch}
                        loading={loading}
                        filteredPlayers={filteredPlayers}
                        inviteCards={inviteCards}
                        handleInvite={handleInvite}
                        onUpdateList={onUpdateList}
                        isUpdating={isUpdating}
                        isOnline={isOnline}
                        onSelectUser={onSelectUser}
                        togglePin={togglePin}
                        sendChallenge={sendChallenge}
                        listKind="find"
                    />
                );
            case "following":
                return (
                    <FindTab
                        search={search}
                        setSearch={setSearch}
                        loading={loading}
                        filteredPlayers={followingPlayers}
                        inviteCards={[]}
                        handleInvite={handleInvite}
                        onUpdateList={onUpdateList}
                        isUpdating={isUpdating}
                        isOnline={isOnline}
                        onSelectUser={onSelectUser}
                        togglePin={togglePin}
                        sendChallenge={sendChallenge}
                        listKind="following"
                    />
                );
            case "pinned":
                return (
                    <PinnedTab
                        pinnedUsers={pinnedUsers}
                        onSelectUser={onSelectUser}
                        togglePin={togglePin}
                        sendChallenge={sendChallenge}
                    />
                );
            case "incoming":
                return <IncomingTab incoming={incoming} acceptChallenge={acceptChallenge} />;
            case "sent":
                return <SentTab outgoing={outgoing} cancelChallenge={cancelChallenge} />;
            case "completed":
                return <CompletedTab completed={completed} user={user} />;
            default:
                return null;
        }
    };

    return (
        <div className="mt-1">
            <div className="flex p-1.5 bg-slate-100 dark:bg-slate-800/50 rounded-2xl mb-1 gap-1 overflow-x-auto custom-scrollbar">
                {[
                    { id: "find", label: "Find", icon: Users },
                    { id: "following", label: "Following", icon: UserCheck, badge: followingPlayers.length, color: "bg-indigo-500" },
                    { id: "pinned", label: "Pinned", icon: Star, badge: pinnedUsers.length, color: "bg-amber-500" },
                    { id: "incoming", label: "Incoming", icon: Inbox, badge: unseenIncomingCount, color: "bg-rose-500" },
                    { id: "sent", label: "Sent", icon: Send, badge: pendingSentCount, color: "bg-blue-500" },
                    { id: "completed", label: "History", icon: History, badge: completed.length, color: "bg-emerald-500" },
                ].map((tab) => {
                    const isActive = activeTab === tab.id;
                    const Icon = tab.icon;

                    return (
                        <button
                            key={tab.id}
                            onClick={() => {
                                if (navigator.vibrate) navigator.vibrate(30);
                                setActiveTab(tab.id as ChallengeTab);
                            }}
                            className={`
                            relative flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all duration-300 whitespace-nowrap active:scale-95
                            ${isActive ? "text-blue-600 dark:text-white" : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"}
                        `}
                            style={{ touchAction: "manipulation" }}
                        >
                            {isActive && (
                                <motion.div
                                    layoutId="activeTabBackground"
                                    className="absolute inset-0 bg-white dark:bg-blue-600 shadow-sm rounded-xl z-0"
                                    transition={{ type: "spring", bounce: 0.15, duration: 0.5 }}
                                />
                            )}

                            <div className="relative z-10 flex items-center gap-2">
                                {Icon && (
                                    <Icon
                                        size={14}
                                        className={isActive ? "text-blue-600 dark:text-white" : "text-slate-400"}
                                    />
                                )}
                                <span className="uppercase tracking-tight">{tab.label}</span>
                                {tab.badge > 0 && (
                                    <span
                                        className={`flex h-5 min-w-[20px] px-1.5 items-center justify-center rounded-full text-[10px] text-white border-2 border-white dark:border-slate-800 ${tab.color || "bg-slate-500"}`}
                                    >
                                        {tab.badge}
                                    </span>
                                )}
                            </div>
                        </button>
                    );
                })}
            </div>

            <div className="min-h-[400px]">
                <AnimatePresence mode="wait">
                    <motion.div
                        key={activeTab}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.2, ease: "easeOut" }}
                    >
                        {loading ? (
                            <div className="space-y-3">
                                {[1, 2, 3, 4].map((i) => (
                                    <div
                                        key={i}
                                        className="h-20 w-full bg-slate-50 dark:bg-slate-900/50 rounded-2xl animate-pulse border border-slate-100 dark:border-white/5"
                                    />
                                ))}
                            </div>
                        ) : (
                            renderTabContent()
                        )}
                    </motion.div>
                </AnimatePresence>
            </div>
        </div>
    );
}