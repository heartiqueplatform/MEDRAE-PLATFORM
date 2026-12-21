"use client";
import { useNavigate, useLocation } from "react-router-dom";
import { useEffect, useState, useRef, useCallback } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useUser } from "@supabase/auth-helpers-react";

import { BLOCKED_ROUTES, TEST_MODE_ALWAYS_SHOW_WELCOME } from "./constants";
import { safeGetItem } from "./storage";
import { useOnlineStatus } from "./hooks/useOnlineStatus";
import { useStreakData } from "./hooks/useStreakData";
import { useReferral } from "./hooks/useReferral";
import { useMessages } from "./hooks/useMessages";
import { useReplies } from "./hooks/useReplies";
import { useWelcomeCadence } from "./hooks/useWelcomeCadence";

import { StreakWelcomeModal } from "./components/StreakWelcomeModal";
import { CommunityFeedModal } from "./components/CommunityFeedModal";
import { MessageThreadModal } from "./components/MessageThreadModal";
import { EmotionPostModal } from "./components/EmotionPostModal";
import { ReferralShareModal } from "./components/ReferralShareModal";

import type { StudentMessage } from "./types";

export default function FloatingStreakCandle() {
    const user = useUser();
    const isOnline = useOnlineStatus();
    const navigate = useNavigate();
    const location = useLocation();

    const isBlockedRoute = BLOCKED_ROUTES.some((route) =>
        route === "/"
            ? location.pathname === "/"
            : location.pathname === route || location.pathname.startsWith(route + "/")
    );
    const hasUser = !!user?.id;

    // ── First name (same logic as before, unchanged) ──
    const [firstName, setFirstName] = useState<string>("Nurse");
    useEffect(() => {
        if (typeof window === "undefined") return;
        const readCached = (): string | null => {
            const keys = ["profile_cache_v1", "app_user_profile_cache", "userProfile"];
            for (const key of keys) {
                try {
                    const raw = localStorage.getItem(key);
                    if (!raw) continue;
                    const parsed = JSON.parse(raw);
                    const data = parsed?.data ?? parsed;
                    const name = data?.name;
                    if (name && name !== "Unknown User" && name !== "Unknown") {
                        return String(name).split(" ")[0];
                    }
                } catch { /* ignore */ }
            }
            const stored = localStorage.getItem("userName");
            if (stored) return stored.split(" ")[0];
            return null;
        };
        const cached = readCached();
        if (cached) setFirstName(cached);
        if (!user?.id) return;
        let cancelled = false;
        (async () => {
            try {
                const { data, error } = await supabase
                    .from("profiles")
                    .select("name")
                    .eq("user_id", user.id)
                    .maybeSingle();
                if (cancelled || error || !data?.name) return;
                const first = String(data.name).trim().split(" ")[0];
                if (first && first !== "Unknown") setFirstName(first);
            } catch { /* silent */ }
        })();
        return () => { cancelled = true; };
    }, [user?.id]);

    useEffect(() => {
        const onProfileUpdate = (e: Event) => {
            const detail = (e as CustomEvent<{ profile?: { name?: string } }>).detail;
            const name = detail?.profile?.name;
            if (name && name !== "Unknown User" && name !== "Unknown") {
                setFirstName(String(name).split(" ")[0]);
            }
        };
        window.addEventListener("profile-updated", onProfileUpdate);
        window.addEventListener("profileUpdated", onProfileUpdate);
        return () => {
            window.removeEventListener("profile-updated", onProfileUpdate);
            window.removeEventListener("profileUpdated", onProfileUpdate);
        };
    }, []);

    // ── Hooks ──
    const { streak, bestStreak, fetchStreakData, initialStreak } = useStreakData(user?.id);
    const { referralCode, referralStats } = useReferral(user?.id);
    const {
        messages, isLoading, pendingCount,
        fetchMessages, flushQueue, handleLike, postMessage,
    } = useMessages(user?.id);
    const {
        repliesByMessage, loadingFor,
        loadReplies, postReply, likeReply, flushReplies,
    } = useReplies(user?.id);

    // ── Modal state ──
    const [showWelcome, setShowWelcome] = useState(false);
    const [showCommunity, setShowCommunity] = useState(false);
    const [showPostModal, setShowPostModal] = useState(false);
    const [showReferralModal, setShowReferralModal] = useState(false);
    const [activePost, setActivePost] = useState<StudentMessage | null>(null);

    const [isReady, setIsReady] = useState(() => initialStreak != null);
    const hasFetchedStreak = useRef(false);
    const hasFetchedMessages = useRef(false);
    const mounted = useRef(true);
    const wasOnlineRef = useRef(isOnline);

    useEffect(() => {
        mounted.current = true;
        if (!user?.id) {
            setIsReady(true);
            return () => { mounted.current = false; };
        }
        if (initialStreak != null) setIsReady(true);
        if (hasFetchedStreak.current) {
            setIsReady(true);
            return () => { mounted.current = false; };
        }
        hasFetchedStreak.current = true;
        fetchStreakData().finally(() => {
            if (mounted.current) setIsReady(true);
        });
        const emergency = setTimeout(() => {
            if (mounted.current) setIsReady(true);
        }, 4000);
        return () => {
            mounted.current = false;
            clearTimeout(emergency);
        };
    }, [user?.id, initialStreak, fetchStreakData]);

    useEffect(() => {
        const t = setTimeout(() => setIsReady(true), 4000);
        return () => clearTimeout(t);
    }, []);

    // Reconnect: flush queues + refresh
    useEffect(() => {
        if (isOnline && !wasOnlineRef.current) {
            flushQueue();
            flushReplies();
            if (user?.id) {
                fetchStreakData(true);
                if (hasFetchedMessages.current) fetchMessages();
            }
        }
        wasOnlineRef.current = isOnline;
    }, [isOnline, user?.id, flushQueue, flushReplies, fetchStreakData, fetchMessages]);

    useEffect(() => {
        if (isOnline && user?.id) flushQueue();
    }, [isOnline, user?.id, flushQueue]);

    // ── Welcome cadence (3 windows/day) ──
    const { eligible, markShown } = useWelcomeCadence(
        isReady && !isBlockedRoute && hasUser,
        TEST_MODE_ALWAYS_SHOW_WELCOME
    );

    useEffect(() => {
        if (!eligible) return;
        const timer = setTimeout(() => {
            setShowWelcome(true);
            markShown();
            if (!hasFetchedMessages.current) {
                hasFetchedMessages.current = true;
                fetchMessages();
            }
        }, TEST_MODE_ALWAYS_SHOW_WELCOME ? 300 : 500);
        return () => clearTimeout(timer);
    }, [eligible, markShown, fetchMessages]);

    // Close everything on blocked route / logout
    useEffect(() => {
        if (!isBlockedRoute && hasUser) return;
        setShowWelcome(false);
        setShowCommunity(false);
        setShowPostModal(false);
        setShowReferralModal(false);
        setActivePost(null);
    }, [isBlockedRoute, hasUser]);

    // ── Handlers ──
    const handleOpenResuscitation = useCallback(() => {
        setShowWelcome(false);
        navigate("/streak/restore");
    }, [navigate]);
    const handleCloseWelcome = useCallback(() => setShowWelcome(false), []);
    const handleOpenCommunity = useCallback(() => {
        setShowWelcome(false);
        setShowCommunity(true);
    }, []);
    const handleCloseCommunity = useCallback(() => setShowCommunity(false), []);
    const handleOpenPost = useCallback(() => {
        setShowCommunity(false);
        setShowPostModal(true);
    }, []);
    const handleClosePost = useCallback(() => setShowPostModal(false), []);
    const handleOpenReferral = useCallback(() => {
        setShowWelcome(false);
        setShowReferralModal(true);
    }, []);
    const handleCloseReferral = useCallback(() => setShowReferralModal(false), []);
    const handleOpenThread = useCallback((msg: StudentMessage) => {
        setActivePost(msg);
    }, []);
    const handleCloseThread = useCallback(() => {
        setActivePost(null);
    }, []);
    const handleBackFromThread = useCallback(() => {
        setActivePost(null);
        setShowCommunity(true);
    }, []);

    const handleSubmitPost = useCallback(
        async (message: string, emotion: any, isAnonymous: boolean) => {
            await postMessage(message, emotion, isAnonymous);
        },
        [postMessage]
    );

    if (isBlockedRoute || !hasUser) return null;

    return (
        <>
            {showWelcome && (
                <StreakWelcomeModal
                    name={firstName}
                    streak={streak}
                    bestStreak={bestStreak}
                    isOnline={isOnline}
                    pendingCount={pendingCount}
                    hasReferral={!!referralCode}
                    referralStats={referralStats}
                    onClose={handleCloseWelcome}
                    onShareFeeling={handleOpenPost}
                    onViewCommunity={handleOpenCommunity}
                    onResuscitateClick={handleOpenResuscitation}
                    onOpenReferral={handleOpenReferral}
                />
            )}

            {showCommunity && !activePost && (
                <CommunityFeedModal
                    messages={messages}
                    isLoading={isLoading}
                    isOnline={isOnline}
                    pendingCount={pendingCount}
                    onClose={handleCloseCommunity}
                    onLike={handleLike}
                    onShareFeeling={handleOpenPost}
                    onOpenThread={handleOpenThread}
                />
            )}

            {activePost && (
                <MessageThreadModal
                    post={activePost}
                    replies={repliesByMessage[activePost.id] ?? []}
                    isLoadingReplies={!!loadingFor[activePost.id]}
                    isOnline={isOnline}
                    onClose={handleCloseThread}
                    onBack={handleBackFromThread}
                    onLoad={() => loadReplies(activePost.id)}
                    onPostReply={(text, anon) => postReply(activePost.id, text, anon)}
                    onLikeReply={(replyId) => likeReply(activePost.id, replyId)}
                />
            )}

            {showReferralModal && (
                <ReferralShareModal
                    isOpen={showReferralModal}
                    onClose={handleCloseReferral}
                    referralCode={referralCode}
                    referralStats={referralStats}
                />
            )}

            {showPostModal && (
                <EmotionPostModal
                    isOpen={showPostModal}
                    isOnline={isOnline}
                    onClose={handleClosePost}
                    onSubmit={handleSubmitPost}
                />
            )}
        </>
    );
}