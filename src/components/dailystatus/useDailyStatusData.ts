// src/components/dailystatus/useDailyStatusData.ts
// Data hook for the daily feed. Owns:
//   • feed load (cache-first, persistent, in-flight dedupe, offline-safe)
//   • pull-new-posts (focus/visibility)
//   • realtime channel for daily_posts
//   • view recording (record_daily_post_view RPC) — the ONLY place it fires
//   • like toggle (optimistic + rollback)
//   • post / delete / duration-change mutations
//   • profile fetch (once per user)
//
// No UI. No JSX. The orchestrator renders the result.

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/context/AuthProvider";
import { useConnectivity } from "@/context/ConnectivityContext";
import { supabase } from "@/lib/supabaseClient";
import { toast } from "sonner";
import { bumpPulse } from "@/lib/dailystatus/pulseStore";
import {
    uploadToCloudinary,
    prettyDuration,
    normalizePost,
} from "@/components/dailystatus/helpers";
import {
    readFeedCache,
    isFeedFresh,
    writeFeedCache,
    patchFeedCache,
    getInFlight,
    setInFlight,
    clearInFlight,
    clearFeedCacheFor,
} from "./feedCache";
import { loadSeenSet, saveSeenSet, flushSeenWrites } from "@/components/dailystatus/seenStore";

export function useDailyStatusData() {
    const { user } = useAuth();
    const { isOnline } = useConnectivity();

    // Synchronous seed from persistent cache — the very first paint after
    // an offline reopen already has the feed.
    const initialRef = useRef<{ posts: any[]; latestCreatedAt: string | null } | null>(
        (() => {
            if (!user?.id) return null;
            const c = readFeedCache(user.id);
            if (!c) return null;
            return { posts: c.posts, latestCreatedAt: c.latestCreatedAt };
        })()
    );

    const [dailyPosts, setDailyPosts] = useState<any[]>(
        () => initialRef.current?.posts ?? []
    );
    const [loading, setLoading] = useState<boolean>(
        () => (initialRef.current?.posts?.length ?? 0) === 0
    );
    const [profileData, setProfileData] = useState<any>(null);
    const [newPostsBanner, setNewPostsBanner] = useState(0);
    const [seenPostIds, setSeenPostIds] = useState<Set<number>>(() => new Set());

    const viewedRef = useRef(new Set<number>());
    const seenDwellRef = useRef(new Map<number, ReturnType<typeof setTimeout>>());
    const pendingLikesRef = useRef(new Set<number>());
    const latestCreatedAtRef = useRef<string | null>(
        initialRef.current?.latestCreatedAt ?? null
    );
    const realtimeRef = useRef<any>(null);
    const hasLoadedOnceRef = useRef((initialRef.current?.posts?.length ?? 0) > 0);

    // ── Seen set hydration ───────────────────────────────────────────────
    useEffect(() => {
        if (!user?.id) {
            flushSeenWrites();
            setSeenPostIds(new Set());
            return;
        }
        setSeenPostIds(loadSeenSet(user.id));
        viewedRef.current = new Set();
        seenDwellRef.current.forEach((t) => clearTimeout(t));
        seenDwellRef.current.clear();
    }, [user?.id]);

    // ── Clear this user's feed cache on logout / switch ──────────────────
    const prevUserIdRef = useRef<string | undefined>(user?.id);
    useEffect(() => {
        const prev = prevUserIdRef.current;
        if (prev && prev !== user?.id) {
            clearFeedCacheFor(prev);
        }
        prevUserIdRef.current = user?.id;
    }, [user?.id]);

    // ── Profile (once per user) ──────────────────────────────────────────
    useEffect(() => {
        if (!user?.id) return;
        let alive = true;
        if (typeof navigator !== "undefined" && navigator.onLine === false) return;
        supabase
            .from("profiles")
            .select("username, name, avatar_url, institution, county")
            .eq("user_id", user.id)
            .single()
            .then(({ data }) => {
                if (!alive || !data) return;
                setProfileData(data);
            });
        return () => { alive = false; };
    }, [user?.id]);

    // ── Merge server truth into seen set (never removes locally-seen) ────
    const reconcileServerSeen = useCallback((posts: any[], uid: string) => {
        setSeenPostIds((prev) => {
            const next = new Set(prev);
            let changed = false;
            for (const p of posts) {
                if (p.viewed_by_me === true && !next.has(p.id)) {
                    next.add(p.id);
                    changed = true;
                }
            }
            if (changed) saveSeenSet(uid, next);
            return changed ? next : prev;
        });
    }, []);

    // ── Feed load (cache-first, deduped, offline-safe) ───────────────────
    const loadRankedFeed = useCallback(
        async (opts?: { force?: boolean }) => {
            if (!user?.id) return;
            const uid = user.id;

            const cached = readFeedCache(uid);
            if (cached && !opts?.force) {
                setDailyPosts(cached.posts);
                latestCreatedAtRef.current = cached.latestCreatedAt;
                reconcileServerSeen(cached.posts, uid);
                setLoading(false);
                hasLoadedOnceRef.current = true;
                if (isFeedFresh(cached)) return;
                if (!isOnline) return;
            }

            if (!isOnline) {
                setLoading(false);
                return;
            }

            const existing = getInFlight(uid);
            if (existing && !opts?.force) {
                await existing;
                return;
            }

            const run = (async () => {
                try {
                    const { data, error } = await supabase.rpc("get_daily_feed", { p_limit: 20 });
                    if (error) throw error;
                    const list = (data || []).map(normalizePost);
                    reconcileServerSeen(list, uid);
                    setDailyPosts(list);

                    const newest = list.reduce(
                        (acc, p) => (!acc || p.created_at > acc ? p.created_at : acc),
                        null
                    );
                    if (newest) latestCreatedAtRef.current = newest;

                    writeFeedCache({
                        userId: uid,
                        posts: list,
                        fetchedAt: Date.now(),
                        latestCreatedAt: latestCreatedAtRef.current,
                    });

                    hasLoadedOnceRef.current = true;
                    setNewPostsBanner(0);
                } catch (err) {
                    console.error("Ranked feed load failed:", err);
                } finally {
                    setLoading(false);
                    clearInFlight(uid);
                }
            })();

            setInFlight(uid, run);
            await run;
        },
        [user?.id, isOnline, reconcileServerSeen]
    );

    // ── Pull new posts ───────────────────────────────────────────────────
    const pullNewPosts = useCallback(async () => {
        if (!user?.id || !isOnline) return;
        try {
            const { data, error } = await supabase.rpc("get_latest_daily_posts", {
                p_since: latestCreatedAtRef.current,
                p_limit: 20,
            });
            if (error) throw error;
            const incoming = (data || []).map(normalizePost);
            if (incoming.length === 0) return;

            setDailyPosts((prev) => {
                const ids = new Set(prev.map((p) => p.id));
                const fresh = incoming.filter((p) => !ids.has(p.id));
                if (fresh.length === 0) return prev;
                setNewPostsBanner((n) => n + fresh.length);
                bumpPulse(fresh.length);
                return [...fresh, ...prev];
            });

            const newest = incoming.reduce(
                (acc, p) => (!acc || p.created_at > acc ? p.created_at : acc),
                latestCreatedAtRef.current
            );
            latestCreatedAtRef.current = newest;
        } catch (err) {
            console.error("Pull new posts failed:", err);
        }
    }, [user?.id, isOnline]);

    const refresh = useCallback(async () => {
        setNewPostsBanner(0);
        await loadRankedFeed({ force: true });
    }, [loadRankedFeed]);

    // ── Initial load ─────────────────────────────────────────────────────
    useEffect(() => {
        if (!user?.id) return;
        // If we seeded from cache, treat as silent refresh.
        const hasCache = (initialRef.current?.posts?.length ?? 0) > 0;
        loadRankedFeed(hasCache ? undefined : undefined);
    }, [user?.id, loadRankedFeed]);

    // ── Focus / visibility pull ──────────────────────────────────────────
    useEffect(() => {
        const onFocus = () => {
            if (!user?.id || !hasLoadedOnceRef.current || document.hidden) return;
            if (document.visibilityState === "visible") pullNewPosts();
        };
        const onVis = () => {
            if (!document.hidden && user?.id && hasLoadedOnceRef.current) pullNewPosts();
        };
        window.addEventListener("focus", onFocus);
        document.addEventListener("visibilitychange", onVis);
        return () => {
            window.removeEventListener("focus", onFocus);
            document.removeEventListener("visibilitychange", onVis);
        };
    }, [user?.id, pullNewPosts]);

    // ── Realtime ─────────────────────────────────────────────────────────
    useEffect(() => {
        if (!user?.id) return;
        if (realtimeRef.current) supabase.removeChannel(realtimeRef.current);

        const ch = supabase
            .channel(`daily-feed-realtime:${user.id}`)
            .on(
                "postgres_changes",
                { event: "INSERT", schema: "public", table: "daily_posts" },
                (payload) => {
                    const newRow = payload.new;
                    if (!newRow) return;
                    if (newRow.user_id === user.id) return;
                    setNewPostsBanner((n) => n + 1);
                    bumpPulse(1);
                }
            )
            .on(
                "postgres_changes",
                { event: "UPDATE", schema: "public", table: "daily_posts" },
                (payload) => {
                    const updated = payload.new;
                    if (!updated) return;
                    const updater = (prev: any[]) =>
                        prev.map((p) =>
                            p.id === Number(updated.id)
                                ? {
                                    ...p,
                                    like_count:
                                        typeof updated.like_count === "number"
                                            ? updated.like_count
                                            : p.like_count,
                                    comment_count:
                                        typeof updated.comment_count === "number"
                                            ? updated.comment_count
                                            : p.comment_count,
                                    view_count:
                                        typeof updated.view_count === "number"
                                            ? updated.view_count
                                            : p.view_count,
                                }
                                : p
                        );
                    setDailyPosts(updater);
                    patchFeedCache(user.id, updater);
                }
            )
            .on(
                "postgres_changes",
                { event: "DELETE", schema: "public", table: "daily_posts" },
                (payload) => {
                    const oldId = Number(payload.old?.id);
                    if (!oldId) return;
                    const remove = (posts: any[]) => posts.filter((p) => p.id !== oldId);
                    setDailyPosts(remove);
                    patchFeedCache(user.id, remove);
                }
            )
            .subscribe();

        realtimeRef.current = ch;
        return () => {
            supabase.removeChannel(ch);
            realtimeRef.current = null;
        };
    }, [user?.id]);

    // ── View recording — the ONLY place record_daily_post_view fires ─────
    const registerSeenTarget = useCallback(
        (el: HTMLDivElement | null, observer: IntersectionObserver | null) => {
            if (!el || !observer) return;
            observer.observe(el);
        },
        []
    );

    const recordView = useCallback((postId: number) => {
        if (!user?.id) return;
        if (viewedRef.current.has(postId)) return;
        viewedRef.current.add(postId);
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
            // Offline — skip the RPC (viewed_by_me will refresh next online load).
            return;
        }
        supabase
            .rpc("record_daily_post_view", { p_post_id: postId })
            .then(({ error }) => {
                if (error) {
                    viewedRef.current.delete(postId);
                    console.warn("View record failed:", error.message);
                }
            });
    }, [user?.id]);

    const clearDwellTimers = useCallback(() => {
        seenDwellRef.current.forEach((t) => clearTimeout(t));
        seenDwellRef.current.clear();
    }, []);

    // ── Like toggle ──────────────────────────────────────────────────────
    const handleToggleLike = useCallback(
        async (postId: number, currentlyLiked: boolean) => {
            if (!user?.id) {
                toast.error("Sign in to like posts");
                return;
            }
            const idNum = Number(postId);
            if (pendingLikesRef.current.has(idNum)) return;
            pendingLikesRef.current.add(idNum);

            const delta = currentlyLiked ? -1 : 1;
            const applyLike = (liked: boolean, d: number) => {
                const updater = (posts: any[]) =>
                    posts.map((p) =>
                        p.id === idNum
                            ? {
                                ...p,
                                liked_by_me: liked,
                                like_count: Math.max((p.like_count || 0) + d, 0),
                            }
                            : p
                    );
                setDailyPosts(updater);
                patchFeedCache(user.id, updater);
            };

            applyLike(!currentlyLiked, delta);

            if (typeof navigator !== "undefined" && navigator.onLine === false) {
                // Offline — keep optimistic, but tell the user.
                toast.error("You're offline — like will not be saved");
                pendingLikesRef.current.delete(idNum);
                return;
            }

            try {
                const { data: nowLiked, error } = await supabase.rpc(
                    "toggle_daily_post_like",
                    { p_post_id: idNum }
                );
                if (error) throw error;
                if (Boolean(nowLiked) !== !currentlyLiked) {
                    const setLiked = (posts: any[]) =>
                        posts.map((p) =>
                            p.id === idNum ? { ...p, liked_by_me: Boolean(nowLiked) } : p
                        );
                    setDailyPosts(setLiked);
                    patchFeedCache(user.id, setLiked);
                }
            } catch (err) {
                console.error("Like toggle failed:", err);
                applyLike(currentlyLiked, -delta);
                toast.error("Couldn't update like");
            } finally {
                pendingLikesRef.current.delete(idNum);
            }
        },
        [user?.id]
    );

    // ── Post ─────────────────────────────────────────────────────────────
    const createPost = useCallback(
        async (content: string, image: File | null, duration: string) => {
            if (!user?.id) return false;
            if (!content.trim() && !image) {
                toast.error("Cannot post empty content", {
                    description: "Please write something or attach an image before posting.",
                });
                return false;
            }
            if (typeof navigator !== "undefined" && navigator.onLine === false) {
                toast.error("You're offline", {
                    description: "Connect to the internet to share a post.",
                });
                return false;
            }
            try {
                let image_url: string | null = null;
                if (image) image_url = await uploadToCloudinary(image);

                const isForever = duration === "forever";
                const { data: post, error } = await supabase
                    .from("daily_posts")
                    .insert({
                        user_id: user.id,
                        content,
                        image_url,
                        duration,
                        is_forever: isForever,
                    })
                    .select()
                    .single();
                if (error) throw error;

                const withProfile = {
                    ...post,
                    like_count: 0,
                    comment_count: 0,
                    view_count: 0,
                    liked_by_me: false,
                    viewed_by_me: true,
                    is_forever: isForever,
                    expires_at: isForever ? null : post.expires_at,
                    profiles: {
                        username: profileData?.username || "You",
                        name: profileData?.name || "You",
                        avatar_url: profileData?.avatar_url || null,
                        institution: profileData?.institution || "N/A",
                        county: profileData?.county || "N/A",
                    },
                };

                setDailyPosts((prev) => [withProfile, ...prev]);
                patchFeedCache(user.id, (posts) => [withProfile, ...posts]);
                latestCreatedAtRef.current = post.created_at || new Date().toISOString();
                toast.success("Posted successfully!", {
                    description: "Your status has been shared.",
                });
                return true;
            } catch (err) {
                console.error("Error posting:", err);
                toast.error("Upload failed", {
                    description: "Could not save your post. Please check your connection.",
                });
                return false;
            }
        },
        [user?.id, profileData]
    );

    // ── Delete ───────────────────────────────────────────────────────────
    const deletePost = useCallback(
        async (postId: number, postUserId: string) => {
            if (user?.id !== postUserId) {
                toast.error("Permission denied", {
                    description: "You can only delete your own posts",
                });
                return false;
            }
            if (typeof navigator !== "undefined" && navigator.onLine === false) {
                toast.error("You're offline", {
                    description: "Connect to the internet to delete this post.",
                });
                return false;
            }
            const prev = dailyPosts;
            const remove = (posts: any[]) => posts.filter((x) => x.id !== postId);
            setDailyPosts(remove);
            patchFeedCache(user.id, remove);

            const { error } = await supabase.from("daily_posts").delete().eq("id", postId);
            if (error) {
                toast.error("Error", { description: "Could not delete the post." });
                setDailyPosts(prev);
                patchFeedCache(user.id, () => prev);
                return false;
            }
            toast.success("Deleted", {
                description: "Your post was successfully deleted.",
            });
            return true;
        },
        [user?.id, dailyPosts]
    );

    // ── Duration change ──────────────────────────────────────────────────
    const changeDuration = useCallback(
        async (post: any, newDuration: string) => {
            if (!user?.id || post.user_id !== user.id) return;
            if (newDuration === post.duration) return;
            if (typeof navigator !== "undefined" && navigator.onLine === false) {
                toast.error("You're offline", {
                    description: "Connect to the internet to change duration.",
                });
                return;
            }

            const prevPosts = dailyPosts;
            const isForever = newDuration === "forever";
            const updater = (posts: any[]) =>
                posts.map((p) => {
                    if (p.id !== post.id) return p;
                    let newExpiresAt: string | null = null;
                    if (!isForever) {
                        const base = new Date(p.created_at).getTime();
                        const ms =
                            {
                                "24h": 24 * 60 * 60 * 1000,
                                "1w": 7 * 24 * 60 * 60 * 1000,
                                "1m": 30 * 24 * 60 * 60 * 1000,
                                "3m": 90 * 24 * 60 * 60 * 1000,
                            }[newDuration] || 24 * 60 * 60 * 1000;
                        newExpiresAt = new Date(base + ms).toISOString();
                    }
                    return {
                        ...p,
                        duration: newDuration,
                        is_forever: isForever,
                        expires_at: newExpiresAt,
                    };
                });

            setDailyPosts(updater);
            patchFeedCache(user.id, updater);

            try {
                const { error } = await supabase
                    .from("daily_posts")
                    .update({ duration: newDuration, is_forever: isForever })
                    .eq("id", post.id)
                    .eq("user_id", user.id);
                if (error) throw error;
                toast.success("Duration updated", {
                    description: isForever
                        ? "This post will stay forever."
                        : `Post will now expire in ${prettyDuration(newDuration)}.`,
                });
            } catch (err) {
                console.error("Duration update failed:", err);
                toast.error("Couldn't update duration");
                setDailyPosts(prevPosts);
                patchFeedCache(user.id, () => prevPosts);
            }
        },
        [user?.id, dailyPosts]
    );

    // ── Comment count ────────────────────────────────────────────────────
    const changeCommentCount = useCallback(
        (postId: number, delta: number) => {
            if (!user?.id) return;
            const updater = (posts: any[]) =>
                posts.map((p) =>
                    p.id === postId
                        ? { ...p, comment_count: Math.max(0, (p.comment_count || 0) + delta) }
                        : p
                );
            setDailyPosts(updater);
            patchFeedCache(user.id, updater);
        },
        [user?.id]
    );

    return {
        // state
        dailyPosts,
        loading,
        profileData,
        newPostsBanner,
        seenPostIds,
        // refs for the orchestrator's observer
        viewedRef,
        seenDwellRef,
        // actions
        refresh,
        setNewPostsBanner,
        setSeenPostIds,
        reconcileServerSeen,
        registerSeenTarget,
        recordView,
        clearDwellTimers,
        handleToggleLike,
        createPost,
        deletePost,
        changeDuration,
        changeCommentCount,
        // helpers
        latestCreatedAtRef,
    };
}