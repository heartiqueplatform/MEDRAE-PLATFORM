// src/pages/challenge.tsx

"use client";

import { useState } from "react";
import { GlobalLoader } from "@/components/GlobalLoader";
import { UserProfileModal } from "@/components/UserProfileModal";
import { RecentWinsStrip } from "@/components/duel/RecentWinsStrip";
import OfflineLottie from "@/components/OfflineLottie";       // 👈 same as last-minute
import { useConnectivity } from "@/context/ConnectivityContext"; // 👈
import {
    useChallengeEngine,
    StatsDashboard,
    ChallengeTabs,
    BattleScreen,
    SubmitModal,
    WinOverlay,
    LossOverlay,
} from "@/components/challenge";

export default function ChallengePage() {
    const e = useChallengeEngine();
    const { isOnline } = useConnectivity(); // 👈
    const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

    // ─── OFFLINE: never show spinner; show friendly offline screen ───
    if (!isOnline) {
        return (
            <div className="h-[100dvh] w-full flex flex-col bg-background">
                <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
                    <div className="w-40 h-40 sm:w-52 sm:h-52">
                        <OfflineLottie />
                    </div>
                    <p className="mt-4 font-semibold text-gray-700 dark:text-gray-300">
                        You're offline
                    </p>
                    <p className="mt-1 text-sm text-gray-500 dark:text-gray-400 max-w-xs mx-auto">
                        Challenges need a connection to load. Reconnect to view your battles, send
                        challenges, and keep your streak alive.
                    </p>
                </div>
            </div>
        );
    }

    if (!e.user) return <GlobalLoader />;

    const inviteCards = [{ id: "invite-whatsapp", name: "Invite via WhatsApp", type: "whatsapp" }];

    return (
        <>
            {e.activeChallenge && (
                <BattleScreen
                    activeChallenge={e.activeChallenge}
                    currentQIndex={e.currentQIndex}
                    setCurrentQIndex={e.setCurrentQIndex}
                    answers={e.answers}
                    timeLeft={e.timeLeft}
                    handleAnswer={e.handleAnswer}
                    onSubmitClick={() => e.setShowSubmitModal(true)}
                />
            )}

            <StatsDashboard
                wins={e.wins}
                losses={e.losses}
                unseenIncomingCount={e.unseenIncomingCount}
                loading={
                    e.loading &&
                    e.isInitialLoad &&
                    e.players.length === 0 &&
                    e.challenges.length === 0
                }
            />

            <RecentWinsStrip
                onSelectUser={setSelectedUserId}
                currentUserId={e.user?.id}
            />

            <div className="w-full max-w-full mx-auto">
                <ChallengeTabs
                    incoming={e.incoming}
                    outgoing={e.outgoing}
                    completed={e.completed}
                    acceptChallenge={e.acceptChallenge}
                    initialTab={e.initialTab}
                    user={e.user}
                    loading={
                        e.loading &&
                        e.isInitialLoad &&
                        e.players.length === 0 &&
                        e.challenges.length === 0
                    }
                    search={e.search}
                    setSearch={e.setSearch}
                    onlyOnline={e.onlyOnline}
                    setOnlyOnline={e.setOnlyOnline}
                    filteredPlayers={e.filteredPlayers}
                    sendChallenge={e.sendChallenge}
                    inviteCards={inviteCards}
                    handleInvite={e.handleInvite}
                    seenIncomingIds={e.seenIncomingIds}
                    setSeenIncomingIds={e.setSeenIncomingIds}
                    unseenIncomingCount={e.unseenIncomingCount}
                    pendingSentCount={e.pendingSentCount}
                    cancelChallenge={e.cancelChallenge}
                    pinnedUsers={e.pinnedUsers}
                    togglePin={e.togglePin}
                    onUpdateList={e.handleManualUpdate}
                    isUpdating={e.isUpdating}
                    onSelectUser={setSelectedUserId}
                    isOnline={e.isOnline}   // 👈 ADD THIS LINE

                />
            </div>

            <SubmitModal
                show={e.showSubmitModal}
                onCancel={() => e.setShowSubmitModal(false)}
                onConfirm={() => {
                    e.submitChallenge();
                    e.setShowSubmitModal(false);
                }}
            />

            <WinOverlay
                show={e.showWinOverlay}
                onClose={() => e.setShowWinOverlay(false)}
            />

            <LossOverlay
                show={e.showLossOverlay}
                onClose={() => e.setShowLossOverlay(false)}
            />

            <UserProfileModal
                userId={selectedUserId}
                onClose={() => setSelectedUserId(null)}
            />
        </>
    );
}