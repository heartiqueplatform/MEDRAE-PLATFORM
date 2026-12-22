// src/components/challenge/useChallengeEngine.ts

"use client";

import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { useSession } from "@supabase/auth-helpers-react";
import { supabase } from "@/lib/supabaseClient";
import { playSound, initSound } from "@/lib/soundManager";
import { useSearchParams } from "react-router-dom";
import { useFollowingList } from "@/hooks/useFollowingList";
import { useConnectivity } from "@/context/ConnectivityContext";

import { loadCache, saveCache, readSchoolSlug, isCacheFresh } from "./cache";
import {
    PLAYERS_CACHE_KEY,
    CHALLENGES_CACHE_KEY,
    LAST_BATTLE_KEY,
    LAST_BATTLE_SHOWN_KEY,
    SCHOOL_SLUG_KEY,
} from "./constants";
import { burstConfetti, playTimerBeep } from "./utils";
import type { ChallengeTab } from "./types";

export function useChallengeEngine() {
    const session = useSession();
    const user = session?.user;
    const { isOnline } = useConnectivity();

    const [currentQIndex, setCurrentQIndex] = useState(0);
    const [challenges, setChallenges] = useState<any[]>(() => {
        if (typeof window !== "undefined") {
            return loadCache(CHALLENGES_CACHE_KEY) || [];
        }
        return [];
    });
    const [players, setPlayers] = useState<any[]>(() => {
        if (typeof window !== "undefined") {
            const cached = loadCache(PLAYERS_CACHE_KEY);
            if (cached) return cached;
        }
        return [];
    });
    const [search, setSearch] = useState("");
    const [onlyOnline, setOnlyOnline] = useState(false);

    const [tempQuestions, setTempQuestions] = useState<any[]>([]);
    const [pendingTargetUser, setPendingTargetUser] = useState<string | null>(null);
    const [activeChallenge, setActiveChallenge] = useState<any | null>(null);
    const [answers, setAnswers] = useState<string[]>([]);
    const [timeLeft, setTimeLeft] = useState(0);
    const [showSubmitModal, setShowSubmitModal] = useState(false);

    const [loading, setLoading] = useState(() => {
        if (typeof window === "undefined") return false;
        const cachedPlayers = loadCache(PLAYERS_CACHE_KEY);
        const cachedChallenges = loadCache(CHALLENGES_CACHE_KEY);
        const hasCache =
            (cachedPlayers?.length ?? 0) > 0 || (cachedChallenges?.length ?? 0) > 0;
        return !hasCache;
    });
    const [isInitialLoad, setIsInitialLoad] = useState(() => {
        if (typeof window === "undefined") return true;
        const cachedPlayers = loadCache(PLAYERS_CACHE_KEY);
        const cachedChallenges = loadCache(CHALLENGES_CACHE_KEY);
        const hasCache =
            (cachedPlayers?.length ?? 0) > 0 || (cachedChallenges?.length ?? 0) > 0;
        return !hasCache;
    });
    const [showWinOverlay, setShowWinOverlay] = useState(false);
    const [showLossOverlay, setShowLossOverlay] = useState(false);
    const [seenIncomingIds, setSeenIncomingIds] = useState<Set<string>>(new Set());
    const [pinnedUsers, setPinnedUsers] = useState<any[]>(() => {
        const cached = loadCache(PLAYERS_CACHE_KEY);
        if (cached) return cached.filter((p: any) => p.is_pinned);
        return [];
    });
    const [isUpdating, setIsUpdating] = useState(false);
    const [timerWarningPlayed, setTimerWarningPlayed] = useState(false);
    const [searchParams, setSearchParams] = useSearchParams();
    const duelTarget = searchParams.get("duel");

    const [initialTab, setInitialTab] = useState<ChallengeTab>("find");

    useEffect(() => {
        if (!isOnline) {
            setLoading(false);
            setIsInitialLoad(false);
        }
    }, [isOnline]);

    useEffect(() => {
        const hash = (window.location.hash || "").replace("#", "").trim();
        if (
            hash === "find" ||
            hash === "pinned" ||
            hash === "incoming" ||
            hash === "sent" ||
            hash === "completed"
        ) {
            setInitialTab(hash);
        }
    }, []);

    const lastShownBattleId = useRef<string | null>(null);
    const processingCompletedRef = useRef(false);
    const timerRef = useRef<NodeJS.Timeout>();
    const beepIntervalRef = useRef<NodeJS.Timeout>();
    const duelHandledRef = useRef(false);
    const submitGuardRef = useRef(false);
    const sendingRef = useRef(false);

    const pendingChallengesRef = useRef(false);
    const pendingPlayersRef = useRef(false);

    const {
        isFollowing,
        sortFollowing,
        refresh: followingRefresh,
    } = useFollowingList();

    useEffect(() => {
        const cached = loadCache(PLAYERS_CACHE_KEY);
        if (cached) {
            const pinned = cached.filter((user: any) => user.is_pinned);
            setPinnedUsers(pinned);
        }
    }, []);

    const togglePin = useCallback((userId: string) => {
        playSound("ui-tap");

        setPlayers((prevPlayers) => {
            const updatedPlayers = prevPlayers.map((player) =>
                player.user_id === userId
                    ? {
                        ...player,
                        is_pinned: !player.is_pinned,
                        pinned_at: !player.is_pinned ? Date.now() : undefined,
                    }
                    : player
            );

            const updatedCache = updatedPlayers.map((p) => ({
                user_id: p.user_id,
                name: p.name,
                username: p.username,
                avatar_url: p.avatar_url,
                is_online: p.is_online,
                is_pinned: p.is_pinned,
                pinned_at: p.pinned_at,
            }));
            saveCache(PLAYERS_CACHE_KEY, updatedCache);

            const updatedPinned = updatedPlayers.filter((p) => p.is_pinned);
            setPinnedUsers(updatedPinned);

            return updatedPlayers;
        });
    }, []);

    useEffect(() => {
        if (showWinOverlay || showLossOverlay || activeChallenge) {
            document.body.style.overflow = "hidden";
            document.body.style.position = "fixed";
            document.body.style.width = "100%";
        } else {
            document.body.style.overflow = "";
            document.body.style.position = "";
            document.body.style.width = "";
        }
    }, [showWinOverlay, showLossOverlay, activeChallenge]);

    const fetchChallenges = useCallback(async () => {
        if (!user) return;
        if (!isOnline) return;

        if (isCacheFresh(CHALLENGES_CACHE_KEY)) return;

        if (pendingChallengesRef.current) return;

        pendingChallengesRef.current = true;
        try {
            const { data, error } = await supabase
                .from("challenges")
                .select(
                    `
                    id,
                    from_user_id,
                    to_user_id,
                    question_ids,
                    score_to_beat,
                    opponent_score,
                    winner_id,
                    status,
                    completed_at,
                    from_user:from_user_id (name, username, avatar_url),
                    to_user:to_user_id (name, username, avatar_url)
                    `
                )
                .or(`from_user_id.eq.${user.id},to_user_id.eq.${user.id}`)
                .order("completed_at", { ascending: false })
                .limit(100);

            if (error) {
                if (isOnline) console.error("Error fetching challenges:", error);
                return;
            }

            if (data) {
                setChallenges(data || []);
                saveCache(CHALLENGES_CACHE_KEY, data || []);
            }
        } catch (err) {
            if (isOnline) console.error("Error fetching challenges:", err);
        } finally {
            pendingChallengesRef.current = false;
        }
    }, [user, isOnline]);

    const fetchPlayers = useCallback(async () => {
        if (!user) return;
        if (!isOnline) return;

        if (isCacheFresh(PLAYERS_CACHE_KEY)) return;

        if (pendingPlayersRef.current) return;

        pendingPlayersRef.current = true;
        try {
            let mySchoolSlug = readSchoolSlug();

            if (!mySchoolSlug) {
                const { data: me } = await supabase
                    .from("profiles")
                    .select("institution")
                    .eq("user_id", user.id)
                    .single();

                if (me?.institution && me.institution !== "other") {
                    mySchoolSlug = me.institution;
                    try {
                        localStorage.setItem(
                            SCHOOL_SLUG_KEY,
                            JSON.stringify({ slug: mySchoolSlug, ts: Date.now() })
                        );
                    } catch {
                        /* ignore */
                    }
                }
            }

            const { data, error } = await supabase
                .from("profiles")
                .select("user_id, name, username, avatar_url, is_online, institution")
                .neq("user_id", user.id)
                .order("name", { ascending: true })
                .limit(200);

            if (error || !data) {
                if (error && isOnline) console.error("Error fetching players:", error);
                return;
            }

            const existingCache = loadCache(PLAYERS_CACHE_KEY);
            const pinMap = new Map();
            if (existingCache) {
                existingCache.forEach((u: any) => {
                    if (u.is_pinned) {
                        pinMap.set(u.user_id, {
                            is_pinned: true,
                            pinned_at: u.pinned_at,
                        });
                    }
                });
            }

            const mergedData = data.map((player: any) => ({
                ...player,
                is_pinned: pinMap.has(player.user_id),
                pinned_at: pinMap.get(player.user_id)?.pinned_at,
                is_same_school: !!mySchoolSlug && player.institution === mySchoolSlug,
            }));

            const cacheData = mergedData.map((p: any) => ({
                user_id: p.user_id,
                name: p.name,
                username: p.username,
                avatar_url: p.avatar_url,
                is_online: p.is_online,
                institution: p.institution,
                is_pinned: p.is_pinned,
                pinned_at: p.pinned_at,
                is_same_school: p.is_same_school,
            }));

            saveCache(PLAYERS_CACHE_KEY, cacheData);
            setPlayers(mergedData);
            setPinnedUsers(mergedData.filter((p: any) => p.is_pinned));
        } catch (err) {
            if (isOnline) console.error("Error fetching players:", err);
        } finally {
            pendingPlayersRef.current = false;
        }
    }, [user, isOnline]);

    const handleManualUpdate = useCallback(async () => {
        if (isUpdating) return;
        if (!isOnline) return;

        setIsUpdating(true);
        playSound("ui-tap");

        try {
            try {
                localStorage.removeItem(CHALLENGES_CACHE_KEY + "_ts");
                localStorage.removeItem(PLAYERS_CACHE_KEY + "_ts");
            } catch { /* */ }

            try {
                const patch = (key: string) => {
                    const raw = localStorage.getItem(key);
                    if (!raw) return;
                    const parsed = JSON.parse(raw);
                    if (parsed && typeof parsed === "object") {
                        parsed.timestamp = 0;
                        localStorage.setItem(key, JSON.stringify(parsed));
                    }
                };
                patch(CHALLENGES_CACHE_KEY);
                patch(PLAYERS_CACHE_KEY);
            } catch { /* */ }

            await Promise.all([
                fetchChallenges(),
                fetchPlayers(),
                followingRefresh(),   // refreshes the snapshot → re-sorts the list
            ]);
            if (navigator.vibrate) navigator.vibrate(50);
        } catch (err) {
            if (isOnline) console.error("Error updating data:", err);
        } finally {
            setIsUpdating(false);
        }
    }, [fetchChallenges, fetchPlayers, followingRefresh, isUpdating, isOnline]);

    useEffect(() => {
        if (!user) return;

        const cachedPlayers = loadCache(PLAYERS_CACHE_KEY);
        const cachedChallenges = loadCache(CHALLENGES_CACHE_KEY);

        const hasCache =
            (cachedPlayers?.length ?? 0) > 0 || (cachedChallenges?.length ?? 0) > 0;

        if (cachedPlayers?.length > 0) {
            setPlayers(cachedPlayers);
            setPinnedUsers(cachedPlayers.filter((p: any) => p.is_pinned));
        }
        if (cachedChallenges?.length > 0) {
            setChallenges(cachedChallenges);
        }

        if (hasCache) {
            setLoading(false);
            setIsInitialLoad(false);
        }

        if (!isOnline) {
            setLoading(false);
            setIsInitialLoad(false);
            return;
        }

        (async () => {
            try {
                await Promise.all([fetchPlayers(), fetchChallenges()]);
            } finally {
                setLoading(false);
                setIsInitialLoad(false);
            }
        })();
    }, [user, fetchPlayers, fetchChallenges, isOnline]);

    useEffect(() => {
        let debounce: ReturnType<typeof setTimeout> | null = null;

        const handleAutoRefresh = () => {
            if (document.visibilityState !== "visible" || !user) return;
            if (!isOnline) return;

            if (debounce) clearTimeout(debounce);
            debounce = setTimeout(() => {
                fetchChallenges();
                fetchPlayers();
            }, 400);
        };

        document.addEventListener("visibilitychange", handleAutoRefresh);
        window.addEventListener("focus", handleAutoRefresh);

        return () => {
            document.removeEventListener("visibilitychange", handleAutoRefresh);
            window.removeEventListener("focus", handleAutoRefresh);
            if (debounce) clearTimeout(debounce);
        };
    }, [user, fetchChallenges, fetchPlayers, isOnline]);

    useEffect(() => {
        initSound();
    }, []);

    const sendChallenge = useCallback(
        async (targetUserId: string) => {
            if (sendingRef.current) return;

            if (!isOnline) {
                playSound("ui-tap");
                if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
                window.alert(
                    "You're offline. A challenge needs an internet connection to start."
                );
                return;
            }

            sendingRef.current = true;

            try {
                playSound("ui-tap");

                const canSend = !challenges.some(
                    (c) =>
                        (c.from_user_id === user.id &&
                            c.to_user_id === targetUserId &&
                            c.status !== "completed") ||
                        (c.from_user_id === targetUserId &&
                            c.to_user_id === user.id &&
                            c.status !== "completed")
                );

                if (!canSend) {
                    alert("Complete previous challenge with this player first.");
                    return;
                }

                let questionsData: any[] | null = null;
                try {
                    const prefetched = sessionStorage.getItem(
                        `prefetched_questions_${targetUserId}`
                    );
                    if (prefetched) {
                        questionsData = JSON.parse(prefetched);
                        sessionStorage.removeItem(`prefetched_questions_${targetUserId}`);
                    }
                } catch { }

                if (!questionsData || questionsData.length === 0) {
                    const { data, error } = await supabase.rpc("get_random_questions", {
                        limit_count: 10,
                    });
                    if (error || !data) return;
                    questionsData = data;
                }

                setTempQuestions(questionsData);
                setPendingTargetUser(targetUserId);
                setAnswers(Array(questionsData.length).fill(""));
                setCurrentQIndex(0);
                setActiveChallenge({
                    from_user_id: user.id,
                    to_user_id: targetUserId,
                    questions: questionsData,
                    status: "self",
                    score_to_beat: 0,
                });

                setTimeout(() => {
                    if (document.documentElement.requestFullscreen)
                        document.documentElement.requestFullscreen().catch(() => { });
                }, 100);

                setTimeLeft(300);
                setTimerWarningPlayed(false);
            } finally {
                setTimeout(() => {
                    sendingRef.current = false;
                }, 1500);
            }
        },
        [challenges, user, isOnline]
    );

    const acceptChallenge = useCallback(
        async (challenge: any) => {
            if (!isOnline) {
                if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
                window.alert(
                    "You're offline. Reconnect to accept this challenge."
                );
                return;
            }

            playSound("start");
            setSeenIncomingIds((prev) => new Set(prev).add(challenge.id));
            if (!challenge.question_ids || challenge.question_ids.length === 0) return;

            const { data: questionsData } = await supabase
                .from("simulation_questions")
                .select("*")
                .in("id", challenge.question_ids);
            if (!questionsData) return;

            setAnswers(Array(questionsData.length).fill(""));
            setCurrentQIndex(0);
            setActiveChallenge({
                ...challenge,
                questions: questionsData,
                status: "opponent",
            });

            setTimeout(() => {
                if (document.documentElement.requestFullscreen)
                    document.documentElement.requestFullscreen().catch(() => { });
            }, 100);
            setTimeLeft(300);
            setTimerWarningPlayed(false);
        },
        [isOnline]
    );

    const cancelChallenge = useCallback(
        async (challengeId: string) => {
            playSound("ui-tap");
            if (!isOnline) {
                setChallenges((prev) => prev.filter((c) => c.id !== challengeId));
                return;
            }
            const { error } = await supabase
                .from("challenges")
                .delete()
                .eq("id", challengeId);
            if (error) {
                if (isOnline) console.error(error);
            } else {
                try {
                    const raw = localStorage.getItem(CHALLENGES_CACHE_KEY);
                    if (raw) {
                        const parsed = JSON.parse(raw);
                        if (parsed && typeof parsed === "object") {
                            parsed.timestamp = 0;
                            localStorage.setItem(
                                CHALLENGES_CACHE_KEY,
                                JSON.stringify(parsed)
                            );
                        }
                    }
                } catch { /* */ }
                await fetchChallenges();
            }
        },
        [fetchChallenges, isOnline]
    );

    useEffect(() => {
        if (duelTarget) {
            duelHandledRef.current = false;
        }
    }, [duelTarget]);

    useEffect(() => {
        if (!duelTarget) return;
        if (activeChallenge) return;
        if (!players.length) return;
        if (duelHandledRef.current) return;
        if (!isOnline) return;

        const opponent = players.find((p: any) => p.user_id === duelTarget);
        if (!opponent) return;

        duelHandledRef.current = true;

        setSearchParams({}, { replace: true });

        const incomingChallenge = challenges.find(
            (c: any) =>
                c.status === "pending" &&
                c.from_user_id === duelTarget &&
                c.to_user_id === user?.id
        );
        if (incomingChallenge) {
            acceptChallenge(incomingChallenge);
            return;
        }

        const outgoingChallenge = challenges.find(
            (c: any) =>
                c.status === "pending" &&
                c.from_user_id === user?.id &&
                c.to_user_id === duelTarget
        );
        if (outgoingChallenge) return;

        sendChallenge(duelTarget);
    }, [
        duelTarget,
        players,
        activeChallenge,
        challenges,
        user?.id,
        sendChallenge,
        acceptChallenge,
        setSearchParams,
        isOnline,
    ]);

    // Base list: search + online filter only. Tab filtering happens below.
    // Base list: search + online filter only.
    const baseFilteredPlayers = useMemo(() => {
        let filtered = [...players];
        const term = search.trim().toLowerCase();
        if (term) {
            filtered = filtered.filter((p) => {
                const name = (p.name || "").toLowerCase();
                const username = (p.username || "").toLowerCase();
                return name.includes(term) || username.includes(term);
            });
        }
        if (onlyOnline) filtered = filtered.filter((p) => p.is_online);
        return filtered;
    }, [players, search, onlyOnline]);

    // Stable sort — uses the SNAPSHOT (sortFollowing) for the following
    // position. Follow taps do not change the snapshot → the sort does not
    // re-run → rows do not jump. Snapshot refreshes on fresh open /
    // focus / Update.
    const sortedFilteredPlayers = useMemo(() => {
        return [...baseFilteredPlayers].sort((a, b) => {
            if (a.is_pinned && !b.is_pinned) return -1;
            if (!a.is_pinned && b.is_pinned) return 1;
            if (a.is_same_school && !b.is_same_school) return -1;
            if (!a.is_same_school && b.is_same_school) return 1;
            const aFollow = sortFollowing(a.user_id);
            const bFollow = sortFollowing(b.user_id);
            if (aFollow && !bFollow) return -1;
            if (!aFollow && bFollow) return 1;
            return (a.name || "").localeCompare(b.name || "");
        });
    }, [baseFilteredPlayers, sortFollowing]);

    // List of people you follow (top-level "Following" tab).
    const followingPlayers = useMemo(
        () => sortedFilteredPlayers.filter((p) => sortFollowing(p.user_id)),
        [sortedFilteredPlayers, sortFollowing]
    );

    // List of people you do NOT follow (top-level "Find" tab).
    const otherPlayers = useMemo(
        () => sortedFilteredPlayers.filter((p) => !sortFollowing(p.user_id)),
        [sortedFilteredPlayers, sortFollowing]
    );

    // List exposed to the active list tab. The top-level active tab is owned
    // by ChallengeTabs (initialTab / activeTab); the list it consumes via
    // `filteredPlayers` is the **find** list (not-following).
    // The Following list is exposed separately as `followingPlayers`.
    const filteredPlayers = otherPlayers;
    const handleInvite = useCallback((type: string) => {
        playSound("ui-tap");
        const message = `Hey 👋\n\nJoin me on Medrae 🚀\n\nCompete in challenges:\nhttps://medrae.vercel.app/challenge\n\nSign up here:\nhttps://medrae.vercel.app`;
        if (type === "whatsapp")
            window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank");
        if (type === "link") {
            navigator.clipboard.writeText("https://medrae.vercel.app");
            alert("Invite link copied!");
        }
    }, []);

    const handleAnswer = useCallback(
        (idx: number, opt: string) => {
            if (navigator.vibrate) navigator.vibrate(30);
            playSound("ui-tap");
            setAnswers((prev) => {
                const copy = [...prev];
                copy[idx] = opt;
                return copy;
            });
            if (idx < activeChallenge?.questions?.length - 1) {
                setTimeout(
                    () =>
                        setCurrentQIndex((i) =>
                            Math.min(i + 1, activeChallenge.questions.length - 1)
                        ),
                    150
                );
            }
        },
        [activeChallenge]
    );

    const submitChallenge = useCallback(async () => {
        if (!activeChallenge) return;

        if (submitGuardRef.current) return;
        submitGuardRef.current = true;

        try {
            const score = activeChallenge.questions.reduce(
                (acc: number, q: any, idx: number) =>
                    acc + (answers[idx] === q.correct_answer ? 1 : 0),
                0
            );

            if (activeChallenge.status === "self") {
                if (!isOnline) {
                    console.warn("Offline: challenge submission skipped");
                } else {
                    const { error } = await supabase.from("challenges").insert({
                        from_user_id: user?.id,
                        to_user_id: pendingTargetUser,
                        question_ids: tempQuestions.map((q) => q.id),
                        score_to_beat: score,
                        status: "pending",
                    });

                    if (error) {
                        console.error("Error inserting challenge:", error);
                    } else {
                        playSound("notification");
                        try {
                            const raw = localStorage.getItem(CHALLENGES_CACHE_KEY);
                            if (raw) {
                                const parsed = JSON.parse(raw);
                                if (parsed && typeof parsed === "object") {
                                    parsed.timestamp = 0;
                                    localStorage.setItem(
                                        CHALLENGES_CACHE_KEY,
                                        JSON.stringify(parsed)
                                    );
                                }
                            }
                        } catch { /* */ }
                        await fetchChallenges();
                    }
                }
            } else {
                if (isOnline) {
                    const { error } = await supabase
                        .from("challenges")
                        .update({
                            opponent_score: score,
                            status: "completed",
                            winner_id:
                                score > (activeChallenge.score_to_beat || 0)
                                    ? user?.id
                                    : activeChallenge.from_user_id,
                            completed_at: new Date().toISOString(),
                        })
                        .eq("id", activeChallenge.id);

                    if (error) {
                        console.error("Error updating challenge:", error);
                        submitGuardRef.current = false;
                        return;
                    }

                    try {
                        const raw = localStorage.getItem(CHALLENGES_CACHE_KEY);
                        if (raw) {
                            const parsed = JSON.parse(raw);
                            if (parsed && typeof parsed === "object") {
                                parsed.timestamp = 0;
                                localStorage.setItem(
                                    CHALLENGES_CACHE_KEY,
                                    JSON.stringify(parsed)
                                );
                            }
                        }
                    } catch { /* */ }
                    await fetchChallenges();
                }
            }
        } finally {
            if (submitGuardRef.current === true) {
                setActiveChallenge(null);
                setTempQuestions([]);
                setPendingTargetUser(null);
                setAnswers([]);
                setCurrentQIndex(0);
                setTimerWarningPlayed(false);

                if (beepIntervalRef.current) {
                    clearInterval(beepIntervalRef.current);
                    beepIntervalRef.current = undefined;
                }
                if (timerRef.current) {
                    clearInterval(timerRef.current);
                    timerRef.current = undefined;
                }
                if (document.fullscreenElement) {
                    document.exitFullscreen().catch(() => { });
                }
            }
            submitGuardRef.current = false;
        }
    }, [
        activeChallenge,
        answers,
        user,
        pendingTargetUser,
        tempQuestions,
        fetchChallenges,
        isOnline,
    ]);

    useEffect(() => {
        if (!activeChallenge) {
            if (timerRef.current) clearInterval(timerRef.current);
            if (beepIntervalRef.current) {
                clearInterval(beepIntervalRef.current);
                beepIntervalRef.current = undefined;
            }
            return;
        }

        if (timerRef.current) clearInterval(timerRef.current);
        timerRef.current = setInterval(() => {
            setTimeLeft((t) => {
                if (t <= 1) {
                    submitChallenge();
                    return 0;
                }
                return t - 1;
            });
        }, 1000);

        return () => {
            if (timerRef.current) clearInterval(timerRef.current);
            if (beepIntervalRef.current) {
                clearInterval(beepIntervalRef.current);
                beepIntervalRef.current = undefined;
            }
        };
    }, [activeChallenge, submitChallenge]);

    useEffect(() => {
        if (activeChallenge && timeLeft <= 10 && timeLeft > 0) {
            if (!timerWarningPlayed) {
                setTimerWarningPlayed(true);
                playTimerBeep();
            }
        } else if (timeLeft > 10) {
            setTimerWarningPlayed(false);
        }
    }, [timeLeft, activeChallenge, timerWarningPlayed]);

    useEffect(() => {
        if (beepIntervalRef.current) {
            clearInterval(beepIntervalRef.current);
            beepIntervalRef.current = undefined;
        }

        if (activeChallenge && timeLeft <= 5 && timeLeft > 0) {
            beepIntervalRef.current = setInterval(() => {
                playTimerBeep();
            }, 800);
        }

        return () => {
            if (beepIntervalRef.current) {
                clearInterval(beepIntervalRef.current);
                beepIntervalRef.current = undefined;
            }
        };
    }, [timeLeft, activeChallenge]);

    useEffect(() => {
        if (!activeChallenge) {
            if (document.fullscreenElement) document.exitFullscreen();
            return;
        }
        history.pushState(null, "", location.href);
        const handleFullscreenChange = () => {
            if (!document.fullscreenElement && activeChallenge) submitChallenge();
        };
        const handlePopState = () => {
            if (
                activeChallenge &&
                confirm("Leave challenge? Your answers will be submitted.")
            )
                submitChallenge();
            else history.pushState(null, "", location.href);
        };
        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            if (activeChallenge) {
                e.preventDefault();
                e.returnValue = "";
                submitChallenge();
            }
        };
        document.addEventListener("fullscreenchange", handleFullscreenChange);
        window.addEventListener("popstate", handlePopState);
        window.addEventListener("beforeunload", handleBeforeUnload);
        return () => {
            document.removeEventListener("fullscreenchange", handleFullscreenChange);
            window.removeEventListener("popstate", handlePopState);
            window.removeEventListener("beforeunload", handleBeforeUnload);
        };
    }, [activeChallenge, submitChallenge]);

    useEffect(() => {
        if (!activeChallenge && document.fullscreenElement)
            document.exitFullscreen().catch(() => { });
    }, [activeChallenge]);

    const wins = challenges.filter((c) => c.winner_id === user?.id).length;
    const losses = challenges.filter(
        (c) => c.status === "completed" && c.winner_id !== user?.id
    ).length;
    const incoming = challenges.filter(
        (c) => c.to_user_id === user?.id && c.status === "pending"
    );
    const unseenIncomingCount = incoming.filter(
        (c) => !seenIncomingIds.has(c.id)
    ).length;
    const outgoing = challenges.filter(
        (c) => c.from_user_id === user?.id && c.status === "pending"
    );
    const pendingSentCount = outgoing.length;
    const completed = challenges.filter((c) => c.status === "completed");

    const getMostRecentBattle = useCallback(() => {
        if (completed.length === 0) return null;
        return [...completed].sort(
            (a, b) =>
                new Date(b.completed_at).getTime() - new Date(a.completed_at).getTime()
        )[0];
    }, [completed]);

    useEffect(() => {
        if (processingCompletedRef.current || completed.length === 0) return;
        const mostRecent = getMostRecentBattle();
        if (!mostRecent) return;

        const lastShown = localStorage.getItem(LAST_BATTLE_SHOWN_KEY);
        if (lastShown !== mostRecent.id) {
            processingCompletedRef.current = true;
            localStorage.setItem(LAST_BATTLE_SHOWN_KEY, mostRecent.id);
            localStorage.setItem(
                LAST_BATTLE_KEY,
                JSON.stringify({
                    id: mostRecent.id,
                    result:
                        mostRecent.winner_id === user?.id ? "win" : "loss",
                    timestamp: mostRecent.completed_at,
                })
            );

            if (mostRecent.winner_id === user?.id) {
                burstConfetti();
                playSound("trivia-finish");
                setShowWinOverlay(true);
                setTimeout(() => {
                    setShowWinOverlay(false);
                    processingCompletedRef.current = false;
                }, 5000);
            } else {
                playSound("loss");
                setShowLossOverlay(true);
                setTimeout(() => {
                    setShowLossOverlay(false);
                    processingCompletedRef.current = false;
                }, 5000);
            }
        }
    }, [completed, user, getMostRecentBattle]);

    return {
        user,
        isOnline,
        challenges,
        players,
        search,
        setSearch,
        onlyOnline,
        setOnlyOnline,
        activeChallenge,
        currentQIndex,
        setCurrentQIndex,
        answers,
        timeLeft,
        loading,
        isInitialLoad,
        isUpdating,
        showWinOverlay,
        setShowWinOverlay,
        showLossOverlay,
        setShowLossOverlay,
        showSubmitModal,
        setShowSubmitModal,
        initialTab,
        seenIncomingIds,
        setSeenIncomingIds,
        pinnedUsers,
        wins,
        losses,
        incoming,
        outgoing,
        completed,
        unseenIncomingCount,
        pendingSentCount,
        filteredPlayers,
        followingPlayers,
        isFollowing,

        fetchChallenges,
        fetchPlayers,
        handleManualUpdate,
        sendChallenge,
        acceptChallenge,
        cancelChallenge,
        submitChallenge,
        togglePin,
        handleAnswer,
        handleInvite,
    };
}