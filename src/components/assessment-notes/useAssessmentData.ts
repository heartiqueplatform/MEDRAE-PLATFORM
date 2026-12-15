// src/components/assessment-notes/useAssessmentData.ts
//
// Uploader info comes embedded via notes.uploaded_by → profiles.user_id
// (FK: notes_uploaded_by_fkey). One query. v2 cache.

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/context/AuthProvider";
import { CACHE_DURATION } from "./types";
import {
    cleanupLegacyAssessmentCache,
    invalidateStatsCache,
    isFresh,
    pruneAssessmentCaches,
    readNotesCache,
    readStatsCache,
    writeNotesCache,
    writeStatsCache,
} from "./cache";

function withTimeout<T>(promise: Promise<T>, ms = 8000): Promise<T> {
    let settled = false;
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            reject(new Error("Network timeout"));
        }, ms);
        promise
            .then((res) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                resolve(res);
            })
            .catch((err) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                reject(err);
            });
    });
}

function flattenNote(n: any): any {
    const p = Array.isArray(n.profiles) ? n.profiles[0] : n.profiles;
    return {
        ...n,
        uploader_name: p?.name ?? null,
        uploader_avatar: p?.avatar_url ?? null,
        uploader_institution: p?.institution ?? null,
        profiles: undefined,
    };
}

export function useAssessmentData() {
    const { user } = useAuth();
    const userId = user?.id ?? null;

    const [notes, setNotes] = useState<any[]>([]);
    const [loadingNotes, setLoadingNotes] = useState(true);
    const [lastSyncFailed, setLastSyncFailed] = useState(false);

    const [likeCounts, setLikeCounts] = useState<Record<string, number>>({});
    const [viewCounts, setViewCounts] = useState<Record<string, number>>({});
    const [bookmarkedItems, setBookmarkedItems] = useState<string[]>([]);

    const isMounted = useRef(true);
    const isFetchingNotes = useRef(false);
    const isFetchingStats = useRef(false);
    const lastStatsFetch = useRef(0);
    const notesCountRef = useRef(0);

    useEffect(() => {
        isMounted.current = true;
        return () => {
            isMounted.current = false;
        };
    }, []);

    useEffect(() => {
        notesCountRef.current = notes.length;
    }, [notes]);

    useEffect(() => {
        cleanupLegacyAssessmentCache();
        pruneAssessmentCaches(userId);
    }, [userId]);

    useEffect(() => {
        const cached = readNotesCache(userId);
        if (cached.data && cached.data.length > 0) {
            setNotes(cached.data);
            setLoadingNotes(false);
        } else {
            setNotes([]);
            setLoadingNotes(true);
        }
        const stats = readStatsCache(userId);
        if (stats.likes) setLikeCounts(stats.likes);
        if (stats.views) setViewCounts(stats.views);
        if (stats.bookmarked) setBookmarkedItems(stats.bookmarked);
    }, [userId]);

    const fetchNotes = useCallback(async () => {
        if (!isMounted.current || isFetchingNotes.current) return;

        const now = Date.now();
        const cached = readNotesCache(userId);

        if (
            cached.data &&
            cached.data.length > 0 &&
            isFresh(cached.timestamp, CACHE_DURATION)
        ) {
            setNotes(cached.data);
            setLoadingNotes(false);
            return;
        }

        let paintedFromCache = false;
        if (cached.data && cached.data.length > 0) {
            setNotes(cached.data);
            setLoadingNotes(false);
            paintedFromCache = true;
        } else {
            setLoadingNotes(true);
        }

        isFetchingNotes.current = true;
        try {
            const { data, error } = await withTimeout(
                supabase
                    .from("notes")
                    .select(
                        `id, title, description, unit, block, course, institution,
             file_url, file_type, uploaded_by, created_at, tags,
             is_featured, is_public, download_count, view_count, approved,
             category, sub_category, visibility, usage_type,
             profiles!notes_uploaded_by_fkey(name, avatar_url, institution)`,
                    )
                    .eq("is_public", true)
                    .eq("approved", true)
                    .order("created_at", { ascending: false }),
                15000,
            );

            if (error) {
                console.error("Error fetching notes:", error);
                setLastSyncFailed(true);
                return;
            }

            if (!isMounted.current) return;

            if (data && data.length > 0) {
                const flat = (data as any[]).map(flattenNote);
                setNotes(flat);
                writeNotesCache(userId, flat, now);
                setLastSyncFailed(false);
            } else if (!paintedFromCache) {
                setNotes([]);
                setLastSyncFailed(false);
            }
        } catch (error) {
            console.error("Error in fetchNotes:", error);
            setLastSyncFailed(true);
        } finally {
            if (isMounted.current) setLoadingNotes(false);
            isFetchingNotes.current = false;
        }
    }, [userId]);

    const fetchStats = useCallback(async () => {
        if (!userId) return;
        if (isFetchingStats.current) return;
        if (notesCountRef.current === 0) return;

        const now = Date.now();
        if (now - lastStatsFetch.current < 30 * 60 * 1000) return;
        lastStatsFetch.current = now;

        const cached = readStatsCache(userId);
        if (
            cached.likes &&
            cached.timestamp &&
            isFresh(cached.timestamp, 30 * 60 * 1000)
        ) {
            setLikeCounts(cached.likes);
            if (cached.views) setViewCounts(cached.views);
            if (cached.bookmarked) setBookmarkedItems(cached.bookmarked);
            return;
        }

        isFetchingStats.current = true;
        try {
            const noteIds = notes.map((n) => n.id);
            if (noteIds.length === 0) return;

            const [likesRes, viewsRes, userLikesRes] = await withTimeout(
                Promise.all([
                    supabase.from("note_likes").select("note_id").in("note_id", noteIds),
                    supabase.from("note_views").select("note_id").in("note_id", noteIds),
                    supabase
                        .from("note_likes")
                        .select("note_id")
                        .eq("user_id", userId)
                        .in("note_id", noteIds),
                ]),
                8000,
            );

            const likesMap: Record<string, number> = {};
            const viewsMap: Record<string, number> = {};
            const userLiked: string[] = [];

            likesRes?.data?.forEach((l: any) => {
                likesMap[l.note_id] = (likesMap[l.note_id] || 0) + 1;
            });
            viewsRes?.data?.forEach((v: any) => {
                viewsMap[v.note_id] = (viewsMap[v.note_id] || 0) + 1;
            });
            userLikesRes?.data?.forEach((ul: any) => {
                userLiked.push(ul.note_id);
            });

            if (!isMounted.current) return;

            const nextLikes = likesRes?.data ? likesMap : likeCounts;
            const nextViews = viewsRes?.data ? viewsMap : viewCounts;
            const nextBookmarked = userLikesRes?.data ? userLiked : bookmarkedItems;

            if (likesRes?.data) setLikeCounts(likesMap);
            if (viewsRes?.data) setViewCounts(viewsMap);
            if (userLikesRes?.data) setBookmarkedItems(userLiked);

            writeStatsCache(
                userId,
                { likes: nextLikes, views: nextViews, bookmarked: nextBookmarked },
                now,
            );
        } catch (err) {
            console.error("Error fetching stats:", err);
            setLastSyncFailed(true);
        } finally {
            isFetchingStats.current = false;
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId, likeCounts, viewCounts, bookmarkedItems, notes]);

    useEffect(() => {
        fetchNotes();
    }, [fetchNotes]);

    useEffect(() => {
        if (notes.length > 0) fetchStats();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId, notes.length]);

    useEffect(() => {
        let focusTimer: ReturnType<typeof setTimeout>;
        const handleFocus = () => {
            clearTimeout(focusTimer);
            focusTimer = setTimeout(() => {
                if (!navigator.onLine) return;
                const cached = readNotesCache(userId);
                if (
                    cached.data &&
                    cached.data.length > 0 &&
                    isFresh(cached.timestamp, CACHE_DURATION)
                ) {
                    return;
                }
                fetchNotes();
                fetchStats();
            }, 500);
        };
        window.addEventListener("focus", handleFocus);
        return () => {
            window.removeEventListener("focus", handleFocus);
            clearTimeout(focusTimer);
        };
    }, [fetchNotes, fetchStats, userId]);

    const toggleLike = useCallback(
        async (noteId: string) => {
            if (!userId) return;
            const alreadyLiked = bookmarkedItems.includes(noteId);

            setBookmarkedItems((prev) =>
                alreadyLiked ? prev.filter((id) => id !== noteId) : [...prev, noteId],
            );
            setLikeCounts((prev) => ({
                ...prev,
                [noteId]: Math.max((prev[noteId] || 0) + (alreadyLiked ? -1 : 1), 0),
            }));

            try {
                if (alreadyLiked) {
                    await supabase
                        .from("note_likes")
                        .delete()
                        .match({ note_id: noteId, user_id: userId });
                } else {
                    await supabase
                        .from("note_likes")
                        .insert({ note_id: noteId, user_id: userId });
                }
                invalidateStatsCache(userId);
            } catch (error) {
                setBookmarkedItems((prev) =>
                    alreadyLiked ? [...prev, noteId] : prev.filter((id) => id !== noteId),
                );
                setLikeCounts((prev) => ({
                    ...prev,
                    [noteId]: Math.max((prev[noteId] || 0) + (alreadyLiked ? 1 : -1), 0),
                }));
                console.error("Error toggling like:", error);
            }
        },
        [userId, bookmarkedItems],
    );

    return {
        userId,
        notes,
        setNotes,
        loadingNotes,
        lastSyncFailed,
        likeCounts,
        setLikeCounts,
        viewCounts,
        setViewCounts,
        bookmarkedItems,
        setBookmarkedItems,
        toggleLike,
        fetchNotes,
        fetchStats,
    };
}