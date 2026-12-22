// src/components/QuickDuelStrip.tsx
"use client";

import {
    memo,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { supabase } from "@/lib/supabaseClient";
import {
    Swords,
    Trophy,
    Flame,
    Star,
    StarOff,
    CheckCircle2,
    AlertCircle,
    Loader2,
    Search,
    Users,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { UserProfileModal } from "./UserProfileModal";
import { UserAvatar } from "@/components/ui/avatar";
import { createPortal } from "react-dom";
/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

type Duel = {
    id: string;
    opponent_id: string;
    opponent_name: string;
    opponent_avatar: string | null;
    my_score: number;
    opp_score: number;
    won: boolean;
    completed_at: string;
};

type Player = {
    user_id: string;
    name: string;
    username: string;
    avatar_url: string | null;
    is_online: boolean;
    is_pinned: boolean;
    pinned_at?: number;
    institution?: string | null;
    is_same_school?: boolean;
};

type Props = {
    userId: string;
    initialHistory?: Duel[];
    initialPlayers?: Player[];
};

type ChallengeState =
    | { status: "idle" }
    | { status: "preparing"; player: Player }
    | { status: "ready"; player: Player }
    | { status: "error"; player: Player; message: string };

/* ------------------------------------------------------------------ */
/*  Cache — 60s TTL, scoped per user                                   */
/* ------------------------------------------------------------------ */

// New per-user keys. The old v3 keys (quick_duel_history_v3 /
// quick_duel_players_v3) are orphaned by this change and will be
// cleaned up by `cleanupLegacyDuelCache()` on next mount.
const HISTORY_KEY_PREFIX = "quick_duel_history_v4";
const PLAYERS_KEY_PREFIX = "quick_duel_players_v4";
const LEGACY_KEYS = ["quick_duel_history_v3", "quick_duel_players_v3"] as const;

const CACHE_TTL = 60 * 1000;
const POLL_INTERVAL = 60 * 1000;
const SCHOOL_SLUG_KEY = "school_wars_current_institution_v1";

const historyKey = (userId: string) => `${HISTORY_KEY_PREFIX}_${userId}`;
const playersKey = (userId: string) => `${PLAYERS_KEY_PREFIX}_${userId}`;

function cleanupLegacyDuelCache() {
    if (typeof window === "undefined") return;
    try {
        LEGACY_KEYS.forEach((k) => localStorage.removeItem(k));
    } catch { /* ignore */ }
}

function readCache<T>(key: string): T | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (Date.now() - parsed.t > CACHE_TTL) return null;
        return parsed.d as T;
    } catch {
        return null;
    }
}

function readCacheAny<T>(key: string): T | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        return JSON.parse(raw).d as T;
    } catch {
        return null;
    }
}

function writeCache<T>(key: string, data: T) {
    try {
        localStorage.setItem(key, JSON.stringify({ d: data, t: Date.now() }));
    } catch { }
}

function readSchoolSlug(): string | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(SCHOOL_SLUG_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed?.slug) return null;
        return parsed.slug as string;
    } catch {
        return null;
    }
}

/** True when either cache is stale (expired or missing). */
function isCacheStale(userId: string): boolean {
    return (
        readCache<Duel[]>(historyKey(userId)) === null &&
        readCache<Player[]>(playersKey(userId)) === null
    );
}

/** True when the error is a network-class failure (offline / timeout). */
function isOfflineClassError(err: unknown): boolean {
    if (!err) return false;
    const name = (err as any)?.name;
    const message = String((err as any)?.message ?? "");
    if (name === "OfflineError" || name === "TimeoutError") return true;
    if (name === "AbortError") return true;
    if (
        message.includes("Failed to fetch") ||
        message.includes("NetworkError") ||
        message.includes("Load failed")
    ) {
        return true;
    }
    return false;
}

/* ------------------------------------------------------------------ */
/*  Main component                                                     */
/* ------------------------------------------------------------------ */

function QuickDuelStripBase({ userId, initialHistory, initialPlayers }: Props) {
    const navigate = useNavigate();

    // One-shot cleanup of the old non-scoped cache. Runs once per mount.
    useEffect(() => {
        cleanupLegacyDuelCache();
    }, []);

    const hKey = historyKey(userId);
    const pKey = playersKey(userId);

    const cachedHistory = useMemo(
        () => readCacheAny<Duel[]>(hKey),
        [hKey]
    );
    const cachedPlayers = useMemo(
        () => readCacheAny<Player[]>(pKey),
        [pKey]
    );

    const seedHistory =
        (initialHistory?.length ?? 0) > 0
            ? initialHistory!
            : (cachedHistory?.length ?? 0) > 0
                ? cachedHistory!
                : (initialHistory ?? cachedHistory ?? []);

    const seedPlayers =
        (initialPlayers?.length ?? 0) > 0
            ? initialPlayers!
            : (cachedPlayers?.length ?? 0) > 0
                ? cachedPlayers!
                : (initialPlayers ?? cachedPlayers ?? []);

    const [history, setHistory] = useState<Duel[]>(seedHistory);
    const [players, setPlayers] = useState<Player[]>(seedPlayers);
    const [loading, setLoading] = useState(
        seedHistory.length === 0 && seedPlayers.length === 0
    );
    const [refreshing, setRefreshing] = useState(false);
    const [isOffline, setIsOffline] = useState(
        typeof navigator !== "undefined" ? navigator.onLine === false : false
    );
    const fetchedRef = useRef(false);
    const isMountedRef = useRef(true);
    const abortRef = useRef<AbortController | null>(null);
    const pinsRef = useRef<Map<string, { is_pinned: boolean; pinned_at?: number }>>(
        new Map()
    );
    const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
    const [challenge, setChallenge] = useState<ChallengeState>({ status: "idle" });
    useEffect(() => {
        const open = challenge.status !== "idle";

        document.body.style.overflow = open ? "hidden" : "";

        const footer =
            document.querySelector<HTMLElement>("[data-app-footer]") ||
            document.querySelector<HTMLElement>(".app-bottom-nav") ||
            document.querySelector<HTMLElement>("footer") ||
            document.querySelector<HTMLElement>("#bottom-nav") ||
            document.querySelector<HTMLElement>(".bottom-nav");

        if (footer) footer.style.display = open ? "none" : "";

        return () => {
            document.body.style.overflow = "";
            if (footer) footer.style.display = "";
        };
    }, [challenge.status]);
    const [schoolSlug, setSchoolSlug] = useState<string | null>(() => readSchoolSlug());

    useEffect(() => {
        const map = new Map<string, { is_pinned: boolean; pinned_at?: number }>();
        players.forEach((p) => {
            if (p.is_pinned) {
                map.set(p.user_id, { is_pinned: true, pinned_at: p.pinned_at });
            }
        });
        pinsRef.current = map;
    }, [players]);

    /* -------------------------------------------------------------- */
    /*  Fetch                                                          */
    /* -------------------------------------------------------------- */
    const fetchData = useCallback(
        async (force = false) => {
            if (!userId) return;
            if (!force && fetchedRef.current) return;
            fetchedRef.current = true;

            if (abortRef.current) abortRef.current.abort();
            const controller = new AbortController();
            abortRef.current = controller;

            const instantHistory = readCacheAny<Duel[]>(historyKey(userId));
            const instantPlayers = readCacheAny<Player[]>(playersKey(userId));
            if (instantHistory && instantHistory.length > 0) {
                setHistory(instantHistory);
                setLoading(false);
            }
            if (instantPlayers && instantPlayers.length > 0) {
                setPlayers(instantPlayers);
                setLoading(false);
            }

            try {
                const { data: meData, error: meError } = await supabase
                    .from("profiles")
                    .select("institution")
                    .eq("user_id", userId)
                    .single();

                if (controller.signal.aborted) return;
                if (meError) throw meError;

                const dbInstitution =
                    meData?.institution && meData.institution !== "other"
                        ? meData.institution
                        : null;

                let mySchoolSlug = readSchoolSlug();
                if (dbInstitution !== mySchoolSlug) {
                    mySchoolSlug = dbInstitution;
                    if (mySchoolSlug) {
                        try {
                            localStorage.setItem(
                                SCHOOL_SLUG_KEY,
                                JSON.stringify({ slug: mySchoolSlug, ts: Date.now() })
                            );
                        } catch { /* ignore */ }
                        if (isMountedRef.current) setSchoolSlug(mySchoolSlug);
                    } else {
                        try {
                            localStorage.removeItem(SCHOOL_SLUG_KEY);
                        } catch { /* ignore */ }
                        if (isMountedRef.current) setSchoolSlug(null);
                    }
                }

                const duelsPromise = supabase
                    .from("challenges")
                    .select(
                        `id, from_user_id, to_user_id, score_to_beat, opponent_score,
                         winner_id, completed_at,
                         from_user:from_user_id(user_id, name, avatar_url),
                         to_user:to_user_id(user_id, name, avatar_url)`
                    )
                    .or(`from_user_id.eq.${userId},to_user_id.eq.${userId}`)
                    .eq("status", "completed")
                    .order("completed_at", { ascending: false })
                    .limit(5);

                const schoolPromise = mySchoolSlug
                    ? supabase
                        .from("profiles")
                        .select("user_id, name, username, avatar_url, is_online, institution")
                        .eq("institution", mySchoolSlug)
                        .neq("user_id", userId)
                        .limit(50)
                    : Promise.resolve({ data: [], error: null } as any);

                let globalQuery = supabase
                    .from("profiles")
                    .select("user_id, name, username, avatar_url, is_online, institution")
                    .neq("user_id", userId);

                if (mySchoolSlug) {
                    globalQuery = globalQuery.neq("institution", mySchoolSlug);
                }

                const globalPromise = globalQuery.limit(50);

                const [duelsRes, schoolRes, globalRes] = await Promise.all([
                    duelsPromise,
                    schoolPromise,
                    globalPromise,
                ]);

                if (controller.signal.aborted) return;
                if (!isMountedRef.current) return;

                const schoolRows: any[] = schoolRes?.data ?? [];

                const duels: Duel[] = (duelsRes.data ?? []).map((c: any) => {
                    const iAmFrom = c.from_user_id === userId;
                    const my = iAmFrom ? c.score_to_beat : c.opponent_score;
                    const opp = iAmFrom ? c.opponent_score : c.score_to_beat;
                    const oppUser = iAmFrom ? c.to_user : c.from_user;
                    return {
                        id: c.id,
                        opponent_id: oppUser?.user_id ?? "",
                        opponent_name: oppUser?.name?.split(" ")[0] ?? "Peer",
                        opponent_avatar: oppUser?.avatar_url ?? null,
                        my_score: my ?? 0,
                        opp_score: opp ?? 0,
                        won: c.winner_id === userId,
                        completed_at: c.completed_at,
                    };
                });

                const pinMap = pinsRef.current;

                const toPlayer = (p: any, sameSchool: boolean): Player => {
                    const pin = pinMap.get(p.user_id);
                    return {
                        user_id: p.user_id,
                        name: p.name || "Unknown",
                        username: p.username || "nurse",
                        avatar_url: p.avatar_url ?? null,
                        is_online: !!p.is_online,
                        is_pinned: !!pin?.is_pinned,
                        pinned_at: pin?.pinned_at,
                        institution: p.institution ?? null,
                        is_same_school: sameSchool,
                    };
                };

                const schoolPlayers = schoolRows.map((p: any) => toPlayer(p, true));
                const schoolIds = new Set(schoolPlayers.map((p) => p.user_id));

                const globalPlayers = (globalRes?.data ?? [])
                    .filter((p: any) => !schoolIds.has(p.user_id))
                    .map((p: any) => toPlayer(p, false));

                const mergedPlayers = [...schoolPlayers, ...globalPlayers];

                if (duelsRes.data) {
                    setHistory(duels);
                    writeCache(historyKey(userId), duels);
                }
                if (globalRes?.data || schoolRows.length > 0) {
                    setPlayers(mergedPlayers);
                    writeCache(playersKey(userId), mergedPlayers);
                }
                setIsOffline(false);
            } catch (err) {
                if (isOfflineClassError(err)) {
                    setIsOffline(true);
                }
            } finally {
                if (abortRef.current === controller) {
                    abortRef.current = null;
                }
                if (isMountedRef.current) {
                    setLoading(false);
                    setRefreshing(false);
                }
            }
        },
        [userId]
    );

    useEffect(() => {
        const goOnline = () => {
            setIsOffline(false);
            fetchedRef.current = false;
            fetchData(true);
        };
        const goOffline = () => setIsOffline(true);
        window.addEventListener("online", goOnline);
        window.addEventListener("offline", goOffline);
        return () => {
            window.removeEventListener("online", goOnline);
            window.removeEventListener("offline", goOffline);
        };
    }, [fetchData]);

    useEffect(() => {
        isMountedRef.current = true;
        fetchData(false);

        const refreshIfStale = () => {
            if (document.hidden) return;
            if (isCacheStale(userId)) fetchData(true);
        };

        window.addEventListener("focus", refreshIfStale);
        document.addEventListener("visibilitychange", refreshIfStale);

        const intervalId = setInterval(() => {
            if (document.hidden) return;
            if (isCacheStale(userId)) fetchData(true);
        }, POLL_INTERVAL);

        return () => {
            isMountedRef.current = false;
            window.removeEventListener("focus", refreshIfStale);
            document.removeEventListener("visibilitychange", refreshIfStale);
            clearInterval(intervalId);
            if (abortRef.current) abortRef.current.abort();
            abortRef.current = null;
        };
    }, [fetchData, userId]);

    useEffect(() => {
        const onSchoolChanged = () => {
            if (!isMountedRef.current) return;
            setSchoolSlug(readSchoolSlug());
            fetchedRef.current = false;
            fetchData(true);
        };
        const onStorage = (e: StorageEvent) => {
            if (e.key === SCHOOL_SLUG_KEY) onSchoolChanged();
        };
        window.addEventListener("storage", onStorage);
        window.addEventListener("profileUpdated", onSchoolChanged as EventListener);
        return () => {
            window.removeEventListener("storage", onStorage);
            window.removeEventListener("profileUpdated", onSchoolChanged as EventListener);
        };
    }, [fetchData]);

    const togglePin = useCallback((playerId: string) => {
        if (navigator.vibrate) navigator.vibrate(15);
        setPlayers((prev) => {
            const next = prev.map((p) =>
                p.user_id === playerId
                    ? {
                        ...p,
                        is_pinned: !p.is_pinned,
                        pinned_at: !p.is_pinned ? Date.now() : undefined,
                    }
                    : p
            );
            writeCache(playersKey(userId), next);
            return next;
        });
    }, [userId]);

    const sortedPlayers = useMemo(() => {
        return [...players].sort((a, b) => {
            if (a.is_pinned && !b.is_pinned) return -1;
            if (!a.is_pinned && b.is_pinned) return 1;
            if (a.is_pinned && b.is_pinned) {
                return (b.pinned_at ?? 0) - (a.pinned_at ?? 0);
            }
            if (a.is_same_school && !b.is_same_school) return -1;
            if (!a.is_same_school && b.is_same_school) return 1;
            if (a.is_online && !b.is_online) return -1;
            if (!a.is_online && b.is_online) return 1;
            return a.name.localeCompare(b.name);
        });
    }, [players]);

    const sendChallenge = useCallback(
        async (player: Player) => {
            if (!userId || !player.user_id) return;
            if (navigator.vibrate) navigator.vibrate(20);
            setChallenge({ status: "preparing", player });

            const startedAt = Date.now();
            const MIN_DISPLAY_MS = 800;
            const READY_HOLD_MS = 600;

            try {
                const { data, error } = await supabase.rpc("get_random_questions", {
                    limit_count: 10,
                });
                if (error) throw error;

                try {
                    sessionStorage.setItem(
                        `prefetched_questions_${player.user_id}`,
                        JSON.stringify(data ?? [])
                    );
                } catch { }

                const elapsed = Date.now() - startedAt;
                if (elapsed < MIN_DISPLAY_MS) {
                    await new Promise((r) => setTimeout(r, MIN_DISPLAY_MS - elapsed));
                }

                if (!isMountedRef.current) return;
                setChallenge({ status: "ready", player });

                setTimeout(() => {
                    if (!isMountedRef.current) return;
                    navigate(`/challenge?duel=${player.user_id}`);
                    setTimeout(() => {
                        if (isMountedRef.current) {
                            setChallenge({ status: "idle" });
                        }
                    }, 220);
                }, READY_HOLD_MS);
            } catch (err: any) {
                if (!isMountedRef.current) return;
                console.error("Challenge prep failed:", err);
                setChallenge({
                    status: "error",
                    player,
                    message: err?.message ?? "Could not prepare challenge",
                });
            }
        },
        [userId, navigate]
    );

    const retryChallenge = useCallback(() => {
        if (challenge.status === "error") {
            sendChallenge(challenge.player);
        }
    }, [challenge, sendChallenge]);

    const dismissChallenge = useCallback(() => {
        setChallenge({ status: "idle" });
    }, []);

    const handleRematch = useCallback(
        (opponentId: string) => {
            const player = players.find((p) => p.user_id === opponentId);
            if (player) {
                sendChallenge(player);
            } else {
                navigate(`/challenge?duel=${opponentId}`);
            }
        },
        [players, sendChallenge, navigate]
    );

    const lastDuel = history[0];

    const goToChallengePage = useCallback(() => {
        if (navigator.vibrate) navigator.vibrate(10);
        navigate("/challenge");
    }, [navigate]);

    const hasDiskCache =
        (readCacheAny<Duel[]>(hKey)?.length ?? 0) > 0 ||
        (readCacheAny<Player[]>(pKey)?.length ?? 0) > 0;

    const hasVisibleData =
        !!lastDuel ||
        sortedPlayers.length > 0 ||
        (initialHistory?.length ?? 0) > 0 ||
        (initialPlayers?.length ?? 0) > 0;

    if (!hasDiskCache && !hasVisibleData) {
        return <StripSkeleton />;
    }

    /* -------------------------------------------------------------- */
    /*  Render                                                         */
    /* -------------------------------------------------------------- */
    return (
        <>
            <section
                className="w-full bg-white/70 dark:bg-muted/30 backdrop-blur-xl
               rounded-none md:rounded-2xl
               px-3 pt-1 pb-6 md:px-5 md:pt-5 md:pb-5
               font-sans"
                style={{ contain: "layout paint" }}
            >
                <button
                    onClick={goToChallengePage}
                    className="flex items-center gap-2 h-11 px-4 mb-3
               mx-4 md:mx-0
               rounded-xl
               bg-slate-100 dark:bg-white/[0.06]
               text-slate-500 dark:text-slate-400
               hover:bg-slate-200/70 dark:hover:bg-white/[0.1]
               active:scale-[0.99] transition-all
               w-[calc(100%-2rem)] md:w-full"
                    style={{ touchAction: "manipulation" }}
                    aria-label="Search sparring partners"
                >
                    <Search size={15} strokeWidth={2.5} className="shrink-0 text-slate-400 dark:text-slate-500" />
                    <span className="text-[12.5px] font-medium tracking-tight truncate flex-1 text-left">
                        Search sparring partners…
                    </span>
                    <Users size={13} className="shrink-0 text-blue-500/70 dark:text-blue-400/70" />
                </button>
                {sortedPlayers.length > 0 ? (
                    <div
                        className="flex gap-5 overflow-x-auto pb-2 pt-2
                px-1 md:px-1"
                        style={{
                            scrollbarWidth: "none",
                            msOverflowStyle: "none",
                            WebkitOverflowScrolling: "touch",
                        }}
                    >
                        {sortedPlayers.map((p) => (
                            <div
                                key={p.user_id}
                                className="shrink-0 w-[116px] flex flex-col items-center text-center"
                                style={{ contentVisibility: "auto" }}
                            >
                                <div className="relative mb-2">
                                    <button
                                        onClick={() => {
                                            if (navigator.vibrate) navigator.vibrate(10);
                                            setSelectedUserId(p.user_id);
                                        }}
                                        className="block active:scale-[0.97] transition-transform"
                                        style={{ touchAction: "manipulation" }}
                                        aria-label={`View ${p.name}'s profile`}
                                    >
                                        <UserAvatar
                                            src={p.avatar_url}
                                            name={p.name}
                                            size="lg"
                                            alt={p.name}
                                            className={p.is_pinned ? "ring-2 ring-amber-400" : "ring-2 ring-blue-500/20"}
                                        />
                                    </button>
                                </div>

                                <button
                                    onClick={() => {
                                        if (navigator.vibrate) navigator.vibrate(10);
                                        setSelectedUserId(p.user_id);
                                    }}
                                    className="w-full text-center active:scale-[0.98] transition-transform"
                                    style={{ touchAction: "manipulation" }}
                                >
                                    <p className="text-[13px] font-bold text-slate-900 dark:text-white truncate w-full leading-tight mt-1">
                                        {p.name}
                                    </p>
                                    <p className="text-[11px] font-medium text-slate-400 truncate w-full mt-0.5">
                                        @{p.username}
                                    </p>
                                    <span
                                        aria-hidden={!p.is_same_school}
                                        className={`inline-flex items-center gap-0.5 mt-0.5 text-[9px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 ${p.is_same_school ? "visible" : "invisible"}`}
                                    >
                                        Same campus
                                    </span>
                                </button>

                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        togglePin(p.user_id);
                                    }}
                                    className={`mt-1.5 w-full h-7 rounded-md flex items-center justify-center gap-1 transition-all active:scale-95 ${p.is_pinned
                                        ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                                        : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
                                        }`}
                                    style={{ touchAction: "manipulation" }}
                                    aria-label={p.is_pinned ? "Remove favorite" : "Add favorite"}
                                >
                                    {p.is_pinned ? (
                                        <>
                                            <Star size={11} className="fill-amber-500 text-amber-500" strokeWidth={2.5} />
                                            <span className="text-[10px] font-bold tracking-wide">Favorited</span>
                                        </>
                                    ) : (
                                        <>
                                            <StarOff size={11} strokeWidth={2.5} />
                                            <span className="text-[10px] font-bold tracking-wide">+ Favorite</span>
                                        </>
                                    )}
                                </button>

                                <button
                                    onClick={() => sendChallenge(p)}
                                    className="mt-1.5 w-full h-9 rounded-lg bg-blue-600 hover:bg-blue-700 active:scale-95 transition-all flex items-center justify-center gap-1.5"
                                    style={{ touchAction: "manipulation" }}
                                    aria-label={`Challenge ${p.name}`}
                                >
                                    <span className="text-[11px] font-bold text-white tracking-wide">
                                        Challenge Me
                                    </span>
                                </button>
                            </div>
                        ))}
                    </div>
                ) : !loading ? (
                    isOffline ? (
                        <div className="flex flex-col items-center justify-center py-6 text-center px-2">
                            <div className="w-12 h-12 rounded-full bg-amber-500/10 flex items-center justify-center mb-2">
                                <AlertCircle className="w-5 h-5 text-amber-600" strokeWidth={2.5} />
                            </div>
                            <p className="text-[12px] font-bold text-slate-700 dark:text-slate-200">
                                You're offline
                            </p>
                            <p className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 mt-1 leading-snug max-w-[260px]">
                                Check your internet connection. Classmates will load automatically when you're back online.
                            </p>
                        </div>
                    ) : (
                        <div className="flex flex-col items-center justify-center py-6 text-center px-2">
                            <div className="w-12 h-12 rounded-full bg-blue-500/10 flex items-center justify-center mb-2">
                                <Swords className="w-5 h-5 text-blue-600" strokeWidth={2.5} />
                            </div>
                            <p className="text-[12px] font-bold text-slate-700 dark:text-slate-200">
                                Couldn't load classmates
                            </p>
                            <p className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 mt-1 leading-snug max-w-[260px]">
                                This is usually a temporary glitch. Tap below to try again — your classmates are still there.
                            </p>
                            <button
                                onClick={() => {
                                    if (navigator.vibrate) navigator.vibrate(10);
                                    setRefreshing(true);
                                    fetchedRef.current = false;
                                    fetchData(true);
                                }}
                                disabled={refreshing}
                                className="mt-3 h-8 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold tracking-wide active:scale-95 transition-transform disabled:opacity-60 disabled:pointer-events-none"
                                style={{ touchAction: "manipulation" }}
                            >
                                {refreshing ? "Retrying…" : "Retry"}
                            </button>
                        </div>
                    )
                ) : null}

                {lastDuel && (
                    <div
                        className={`mt-4 mx-4 flex items-center gap-3 p-3 rounded-2xl
                md:mx-0 md:px-3
                ${lastDuel.won
                                ? "bg-emerald-500/5"
                                : "bg-rose-500/5"
                            }`}
                    >
                        <div className="relative shrink-0">
                            <UserAvatar
                                src={lastDuel.opponent_avatar}
                                name={lastDuel.opponent_name}
                                size="md"
                                alt={lastDuel.opponent_name}
                                className="!w-[64px] !h-[64px] md:!w-[80px] md:!h-[80px]"
                            />
                            <span
                                className={`absolute -bottom-0.5 -right-0.5 rounded-full flex items-center justify-center ring-2 ring-white dark:ring-gray-900 ${lastDuel.won ? "bg-emerald-500" : "bg-rose-500"
                                    }`}
                                style={{ width: 22, height: 22 }}
                            >
                                {lastDuel.won ? (
                                    <Trophy size={12} className="text-white" strokeWidth={2.5} />
                                ) : (
                                    <Flame size={12} className="text-white" strokeWidth={2.5} />
                                )}
                            </span>
                        </div>

                        <div className="flex-1 min-w-0">
                            <p className="text-[13px] font-bold text-slate-900 dark:text-white truncate leading-tight">
                                {lastDuel.won ? "You beat" : "Lost to"} {lastDuel.opponent_name}
                            </p>
                            <p className="text-[11px] font-bold text-slate-500 tabular-nums mt-0.5">
                                {lastDuel.my_score} – {lastDuel.opp_score}
                            </p>
                        </div>

                        <button
                            onClick={() => handleRematch(lastDuel.opponent_id)}
                            className="px-3.5 h-9 rounded-xl bg-blue-900 dark:bg-white text-white dark:text-slate-900 text-[10px] font-black tracking-wider active:scale-95 transition-transform shrink-0"
                            style={{ touchAction: "manipulation" }}
                        >
                            Rematch
                        </button>
                    </div>
                )}

                <UserProfileModal
                    userId={selectedUserId}
                    onClose={() => setSelectedUserId(null)}
                />
            </section>

            {typeof document !== "undefined" &&
                createPortal(
                    <ChallengeOverlay
                        state={challenge}
                        onDismiss={dismissChallenge}
                        onRetry={retryChallenge}
                    />,
                    document.body
                )}
        </>
    );
}

/* ------------------------------------------------------------------ */
/*  ChallengeOverlay — unchanged                                       */
/* ------------------------------------------------------------------ */

function ChallengeOverlay({
    state,
    onDismiss,
    onRetry,
}: {
    state: ChallengeState;
    onDismiss: () => void;
    onRetry: () => void;
}) {
    const open = state.status !== "idle";

    return (
        <AnimatePresence>
            {open && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="fixed inset-0 z-[2147483647] flex items-center justify-center bg-black/70 backdrop-blur-md"
                    onClick={onDismiss}
                >
                    <motion.div
                        initial={{ scale: 0.94, y: 16, opacity: 0 }}
                        animate={{ scale: 1, y: 0, opacity: 1 }}
                        exit={{ scale: 0.96, opacity: 0 }}
                        transition={{ type: "spring", stiffness: 320, damping: 28 }}
                        className="relative w-[88%] max-w-sm bg-slate-900 dark:bg-muted/100 rounded-xl p-8 border-0 shadow-none overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-blue-500/20 blur-[80px] pointer-events-none" />
                        <div className="absolute -bottom-16 -left-16 w-48 h-48 rounded-full bg-indigo-500/10 blur-[80px] pointer-events-none" />

                        {state.status === "preparing" && (
                            <div className="relative flex flex-col items-center text-center">
                                <div className="relative w-24 h-24 mb-6">
                                    <motion.div
                                        animate={{ scale: [1, 1.15, 1], opacity: [0.4, 0.7, 0.4] }}
                                        transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                                        className="absolute inset-0 rounded-full bg-blue-500/20 blur-2xl"
                                    />
                                    <motion.div
                                        animate={{ rotate: [-12, 12, -12] }}
                                        transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
                                        className="absolute inset-0 flex items-center justify-center"
                                    >
                                        <Swords size={48} className="text-blue-400" strokeWidth={1.5} />
                                    </motion.div>
                                </div>

                                <h3 className="text-xl font-black text-white mb-1">
                                    Preparing Your Duel
                                </h3>
                                <p className="text-sm text-slate-400 mb-6">
                                    Against{" "}
                                    <span className="font-bold text-slate-200">
                                        {state.player.name}
                                    </span>
                                </p>

                                <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden mb-4">
                                    <motion.div
                                        initial={{ x: "-100%" }}
                                        animate={{ x: "200%" }}
                                        transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                                        className="h-full w-1/2 bg-gradient-to-r from-transparent via-blue-400 to-transparent"
                                    />
                                </div>

                                <div className="flex items-center gap-2 text-xs text-slate-500">
                                    <Loader2 size={13} className="animate-spin" />
                                    <span>Fetching 10 clinical questions...</span>
                                </div>
                            </div>
                        )}

                        {state.status === "ready" && (
                            <div className="relative flex flex-col items-center text-center">
                                <motion.div
                                    initial={{ scale: 0 }}
                                    animate={{ scale: 1 }}
                                    transition={{ type: "spring", stiffness: 300, damping: 15 }}
                                    className="w-24 h-24 rounded-full bg-emerald-500/15 flex items-center justify-center mb-6 relative"
                                >
                                    <div className="absolute inset-0 rounded-full bg-emerald-500/30 blur-2xl" />
                                    <CheckCircle2 size={48} className="relative text-emerald-400" strokeWidth={1.8} />
                                </motion.div>

                                <h3 className="text-xl font-black text-white mb-1">
                                    Ready!
                                </h3>
                                <p className="text-sm text-slate-400">
                                    Entering the arena...
                                </p>

                                <div className="flex gap-1 mt-6">
                                    {[0, 1, 2].map((i) => (
                                        <motion.div
                                            key={i}
                                            animate={{ opacity: [0.3, 1, 0.3] }}
                                            transition={{
                                                duration: 1,
                                                repeat: Infinity,
                                                delay: i * 0.15,
                                            }}
                                            className="w-1.5 h-1.5 rounded-full bg-emerald-400"
                                        />
                                    ))}
                                </div>
                            </div>
                        )}

                        {state.status === "error" && (
                            <div className="relative flex flex-col items-center text-center">
                                <div className="w-24 h-24 rounded-full bg-rose-500/15 flex items-center justify-center mb-6 relative">
                                    <div className="absolute inset-0 rounded-full bg-rose-500/20 blur-2xl" />
                                    <AlertCircle size={48} className="relative text-rose-400" strokeWidth={1.8} />
                                </div>

                                <h3 className="text-xl font-black text-white mb-1">
                                    Couldn't Prepare
                                </h3>
                                <p className="text-sm text-slate-400 mb-6">
                                    {state.message}
                                </p>

                                <div className="flex gap-2 w-full">
                                    <button
                                        onClick={onDismiss}
                                        className="flex-1 h-11 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-bold text-sm transition-all active:scale-95"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        onClick={onRetry}
                                        className="flex-1 h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition-all active:scale-95"
                                    >
                                        Try Again
                                    </button>
                                </div>
                            </div>
                        )}
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}

/* ------------------------------------------------------------------ */
/*  Skeleton                                                           */
/* ------------------------------------------------------------------ */

function StripSkeleton() {
    return (
        <section className="w-full bg-white/70 dark:bg-muted/30 backdrop-blur-xl rounded-none md:rounded-2xl px-0 pt-0 pb-5 md:p-5 space-y-5 font-sans"
            style={{ contain: "layout paint" }}
        >
            <div className="flex gap-5 -mx-5 px-4 md:mx-0 md:px-0">
                {[1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="shrink-0 w-[116px] flex flex-col items-center">
                        <div className="w-[80px] h-[80px] rounded-full bg-slate-200 dark:bg-slate-700 animate-pulse mb-2" />
                        <div className="w-16 h-3 rounded bg-slate-200 dark:bg-slate-700 animate-pulse mt-1" />
                        <div className="w-12 h-2.5 rounded bg-slate-200 dark:bg-slate-700 animate-pulse mt-1.5" />
                        <div className="w-20 h-5 rounded-lg bg-slate-200 dark:bg-slate-700 animate-pulse mt-2.5" />
                    </div>
                ))}
            </div>
        </section>
    );
}

/* ------------------------------------------------------------------ */
/*  Export                                                             */
/* ------------------------------------------------------------------ */

export const QuickDuelStrip = memo(QuickDuelStripBase);