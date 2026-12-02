// src/features/medtube/useMedTubeVideos.ts
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "@supabase/auth-helpers-react";
import { supabase } from "@/lib/supabaseClient";
import { PAGE_SIZE } from "./constants";
import { videoCache } from "./videoSource";
import type { Video } from "./types";

interface UseVideosOptions {
    activeTab: string;
    searchTerm?: string;
}

export function useMedTubeVideos({
    activeTab,
    searchTerm = "",
}: UseVideosOptions) {
    const session = useSession();
    const user = session?.user || null;

    const [authReady, setAuthReady] = useState(false);
    useEffect(() => {
        if (session !== undefined) setAuthReady(true);
    }, [session]);

    const [videos, setVideos] = useState<Video[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [hasMore, setHasMore] = useState(true);
    const [page, setPage] = useState(0);
    const [totalCount, setTotalCount] = useState(0);

    const loadingMoreRef = useRef(false);
    const hasMoreRef = useRef(true);
    const videosRef = useRef<Video[]>([]);
    useEffect(() => { videosRef.current = videos; }, [videos]);
    useEffect(() => { loadingMoreRef.current = loadingMore; }, [loadingMore]);
    useEffect(() => { hasMoreRef.current = hasMore; }, [hasMore]);

    const countCacheRef = useRef<Map<string, number>>(new Map());
    const [watchedIds, setWatchedIds] = useState<Set<string>>(new Set());

    useEffect(() => {
        if (!user) return;
        (async () => {
            const { data } = await supabase
                .from("user_video_watch_history")
                .select("video_id")
                .eq("user_id", user.id);
            setWatchedIds(new Set(data?.map((w) => w.video_id) || []));
        })();
    }, [user]);

    const getSortOrder = useCallback(() => {
        if (activeTab === "trending") {
            return { column: "views_count", ascending: false } as const;
        }
        return { column: "created_at", ascending: false } as const;
    }, [activeTab]);

    const getCategoryFilter = useCallback(() => {
        if (activeTab === "mine") return null;
        if (activeTab === "trending" || activeTab === "recent" || activeTab === "all") return null;
        return activeTab;
    }, [activeTab]);

    const loadVideos = useCallback(
        async (pageNum: number, reset = false, forceRefresh = false) => {
            if (!user) return;
            if (loadingMoreRef.current && !reset) return;
            if (!reset && !hasMoreRef.current) return;

            if (reset && !forceRefresh) {
                const watchedArray = Array.from(watchedIds);
                const cached = videoCache.get(user.id, activeTab, watchedArray);
                if (cached && cached.data.length > 0) {
                    setVideos(
                        cached.data.map((v) => ({ ...v, is_watched: watchedIds.has(v.id) }))
                    );
                    setTotalCount(cached.totalCount);
                    setHasMore(cached.data.length >= PAGE_SIZE);
                    setPage(1);
                    setLoading(false);
                    return;
                }
            }

            if (reset) {
                setLoading(true);
                setPage(0);
                setHasMore(true);
                hasMoreRef.current = true;
            } else {
                setLoadingMore(true);
                loadingMoreRef.current = true;
            }

            try {
                const sortOrder = getSortOrder();
                const categoryFilter = getCategoryFilter();

                let currentTotal = totalCount;
                if (reset) {
                    const countKey = `${user.id}:${activeTab}`;
                    const cachedCount = countCacheRef.current.get(countKey);
                    if (cachedCount !== undefined && !forceRefresh) {
                        currentTotal = cachedCount;
                        setTotalCount(cachedCount);
                    } else {
                        let countQuery = supabase
                            .from("medtube_videos")
                            .select("id", { count: "exact", head: true })
                            .eq("is_visible", true);
                        if (categoryFilter) countQuery = countQuery.eq("category", categoryFilter);
                        if (activeTab === "mine" && user) countQuery = countQuery.eq("uploaded_by", user.id);
                        const { count, error: countError } = await countQuery;
                        if (!countError && count !== null) {
                            currentTotal = count;
                            setTotalCount(count);
                            countCacheRef.current.set(countKey, count);
                        }
                    }
                }

                const from = pageNum * PAGE_SIZE;
                const to = from + PAGE_SIZE - 1;

                let query = supabase
                    .from("medtube_videos")
                    .select(`
            *,
            medtube_video_likes!left (user_id),
            medtube_video_views!left (id),
            profiles!uploaded_by (username, name, avatar_url)
          `)
                    .eq("is_visible", true)
                    .range(from, to)
                    .order(sortOrder.column, { ascending: sortOrder.ascending });

                if (categoryFilter) query = query.eq("category", categoryFilter);
                if (activeTab === "mine" && user) query = query.eq("uploaded_by", user.id);
                if (activeTab === "all" && watchedIds.size > 0) {
                    const watchedArray = Array.from(watchedIds);
                    query = query.not("id", "in", `(${watchedArray.join(",")})`);
                }

                const { data: videosData, error } = await query;
                if (error) throw error;

                const moreAvailable = videosData.length === PAGE_SIZE;
                setHasMore(moreAvailable);
                hasMoreRef.current = moreAvailable;

                if (videosData.length === 0 && reset) {
                    setVideos([]);
                    setLoading(false);
                    setLoadingMore(false);
                    loadingMoreRef.current = false;
                    return;
                }

                const enriched: Video[] = videosData.map((video: any) => {
                    const profile = video.profiles;
                    return {
                        ...video,
                        likes_count: video.medtube_video_likes?.length || 0,
                        views_count: video.medtube_video_views?.length || 0,
                        uploader: profile?.username || profile?.name || "Unknown",
                        uploader_avatar: profile?.avatar_url || null,
                        liked_by_me:
                            video.medtube_video_likes?.some(
                                (like: any) => like.user_id === user?.id
                            ) || false,
                        is_watched: watchedIds.has(video.id),
                    };
                });

                if (reset) {
                    setVideos(enriched);
                    setPage(pageNum + 1);
                    videoCache.set(
                        user.id,
                        activeTab,
                        Array.from(watchedIds),
                        enriched,
                        currentTotal
                    );
                } else {
                    const existingIds = new Set(videosRef.current.map((v) => v.id));
                    const newVideos = enriched.filter((v) => !existingIds.has(v.id));
                    const updated = [...videosRef.current, ...newVideos];
                    setVideos(updated);
                    setPage(pageNum + 1);
                    videoCache.set(
                        user.id,
                        activeTab,
                        Array.from(watchedIds),
                        updated,
                        currentTotal
                    );
                }
            } catch (err) {
                console.error("Fetch error:", err);
            } finally {
                setLoading(false);
                setLoadingMore(false);
                loadingMoreRef.current = false;
            }
        },
        [user, activeTab, watchedIds, getSortOrder, getCategoryFilter, totalCount]
    );

    useEffect(() => {
        if (user) loadVideos(0, true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user, activeTab]);

    const markVideoAsWatched = useCallback(
        async (videoId: string) => {
            if (!user) return;
            setWatchedIds((prev) => {
                const next = new Set(prev);
                next.add(videoId);
                return next;
            });
            if (activeTab === "all") {
                setVideos((prev) => prev.filter((v) => v.id !== videoId));
                videoCache.clearForUser(user.id);
            }
            try {
                await supabase.from("user_video_watch_history").upsert(
                    {
                        user_id: user.id,
                        video_id: videoId,
                        watched_at: new Date().toISOString(),
                        completed: true,
                    },
                    { onConflict: "user_id, video_id" }
                );
            } catch (err) {
                console.error("Error marking video as watched:", err);
                await loadVideos(0, true, true);
            }
        },
        [user, activeTab, loadVideos]
    );

    const resetWatchHistory = useCallback(async () => {
        if (!user) return;
        const { error } = await supabase
            .from("user_video_watch_history")
            .delete()
            .eq("user_id", user.id);
        if (!error) {
            setWatchedIds(new Set());
            videoCache.clearForUser(user.id);
            await loadVideos(0, true, true);
        }
    }, [user, loadVideos]);

    const clearCache = useCallback(() => {
        if (!user) return;
        videoCache.clearForUser(user.id);
        countCacheRef.current.clear();
    }, [user]);

    const filteredVideos = useMemo(() => {
        if (!searchTerm.trim()) return videos;
        const q = searchTerm.toLowerCase();
        return videos.filter(
            (v) =>
                v.title.toLowerCase().includes(q) ||
                v.tags?.some((tag) => tag.toLowerCase().includes(q))
        );
    }, [videos, searchTerm]);

    return {
        videos,
        filteredVideos,
        loading,
        loadingMore,
        hasMore,
        page,
        totalCount,
        watchedIds,
        user,
        authReady,
        loadVideos,
        setVideos,
        markVideoAsWatched,
        resetWatchHistory,
        clearCache,
    };
}