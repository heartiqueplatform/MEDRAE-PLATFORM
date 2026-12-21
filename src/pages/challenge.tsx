// src/pages/challenge.tsx

"use client";

import { useEffect, useState } from "react";
import { GlobalLoader } from "@/components/GlobalLoader";
import { UserProfileModal } from "@/components/UserProfileModal";
import { RecentWinsStrip } from "@/components/duel/RecentWinsStrip";
import OfflineLottie from "@/components/OfflineLottie";
import { useConnectivity } from "@/context/ConnectivityContext";
import {
    useChallengeEngine,
    StatsDashboard,
    ChallengeTabs,
    BattleScreen,
    SubmitModal,
    WinOverlay,
    LossOverlay,
} from "@/components/challenge";

const LOAD_TIMEOUT_MS = 8000;

export default function ChallengePage() {
    const e = useChallengeEngine();
    // ── DEBUG: remove after diagnosis ──
    console.log(
        "[ChallengePage] bundle check",
        "e.followingPlayers =",
        Array.isArray(e.followingPlayers) ? `array(${e.followingPlayers.length})` : e.followingPlayers,
        "e.filteredPlayers =",
        Array.isArray(e.filteredPlayers) ? `array(${e.filteredPlayers.length})` : e.filteredPlayers,
        "keys =",
        Object.keys(e).filter((k) => /follow|find|count/i.test(k))
    );
    const { isOnline } = useConnectivity();
    const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

    // ── Escape hatch: if we've been "loading the user" for too long
    //    (e.g. offline at first paint before isOnline flips), don't spin forever.
    const [timedOut, setTimedOut] = useState(false);
    useEffect(() => {
        if (e.user) {
            setTimedOut(false);
            return;
        }
        setTimedOut(false);
        const t = setTimeout(() => setTimedOut(true), LOAD_TIMEOUT_MS);
        return () => clearTimeout(t);
    }, [e.user, isOnline]); // reset the timer if connectivity changes

    // ── OFFLINE (full-screen, same as now, but also shown if we timed out while offline)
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

    // ── Still no user: show loader, but give up after a while
    if (!e.user) {
        if (timedOut) {
            return (
                <div className="h-[100dvh] w-full flex flex-col bg-background">
                    <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
                        <div className="w-40 h-40 sm:w-52 sm:h-52">
                            <OfflineLottie />
                        </div>
                        <p className="mt-4 font-semibold text-gray-700 dark:text-gray-300">
                            Couldn't load your challenges
                        </p>
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400 max-w-xs mx-auto">
                            The connection might be unstable. Check your internet and try again.
                        </p>
                        <button
                            onClick={() => window.location.reload()}
                            className="mt-5 px-5 py-2.5 rounded-full bg-primary text-white text-sm font-semibold active:scale-95 transition-transform"
                        >
                            Retry
                        </button>
                    </div>
                </div>
            );
        }
        return <GlobalLoader />;
    }

    const inviteCards = [{ id: "invite-whatsapp", name: "Invite via WhatsApp", type: "whatsapp" }];
    // ── DEBUG ──
    console.log("[ChallengePage] rendering ChallengeTabs with props",
        "followingPlayers.length =", e.followingPlayers?.length,
        "filteredPlayers.length =", e.filteredPlayers?.length,
    );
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
                    isOnline={e.isOnline}

                    followingPlayers={e.followingPlayers}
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