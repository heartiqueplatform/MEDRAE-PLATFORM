// src/components/resources/useResourcesData.ts
//
// Uploader info (name, avatar_url, institution) now comes embedded in
// the notes query via the FK `notes.uploaded_by → profiles.user_id`
// (constraint name: notes_uploaded_by_fkey). One query, no merge step.
// v2 cache — old v1 entries (no uploader fields) are removed on mount.

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/context/AuthProvider";
import { CACHE_DURATION } from "./types";
import {
    invalidateStatsCache,
    isFresh,
    isRoleCacheFresh,
    pruneResourceCaches,
    readNotesCache,
    readRoleCache,
    readStatsCache,
    writeNotesCache,
    writeRoleCache,
    writeStatsCache,
    cleanupLegacyResourceCache,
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

/**
 * Flatten the embedded `profiles` object (returned by PostgREST as
 * an array or an object depending on the relationship cardinality)
 * into the flat uploader_* fields the cards read.
 */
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

export function useResourcesData() {
    const { user } = useAuth();
    const userId = user?.id ?? null;

    const [notes, setNotes] = useState<any[]>([]);
    const [loadingNotes, setLoadingNotes] = useState(true);
    const [lastSyncFailed, setLastSyncFailed] = useState(false);

    const [likeCounts, setLikeCounts] = useState<Record<string, number>>({});
    const [viewCounts, setViewCounts] = useState<Record<string, number>>({});
    const [bookmarkedItems, setBookmarkedItems] = useState<string[]>([]);

    const [userRole, setUserRole] = useState<
        "student" | "tutor" | "staff" | null
    >(null);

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
        cleanupLegacyResourceCache();
        pruneResourceCaches(userId);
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
        const role = readRoleCache(userId);
        if (role.role) setUserRole(role.role);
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
             is_featured, is_public, download_count, view_count,
             approved, category, sub_category, visibility, usage_type,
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
            const [likesRes, viewsRes, userLikesRes] = await withTimeout(
                Promise.all([
                    supabase.from("note_likes").select("note_id"),
                    supabase.from("note_views").select("note_id"),
                    supabase.from("note_likes").select("note_id").eq("user_id", userId),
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
    }, [userId, likeCounts, viewCounts, bookmarkedItems]);

    useEffect(() => {
        if (!userId) return;
        const cached = readRoleCache(userId);
        if (cached.role) setUserRole(cached.role);
        if (cached.role && isRoleCacheFresh(cached.timestamp)) return;

        let cancelled = false;
        (async () => {
            try {
                const { data, error } = await supabase
                    .from("profiles")
                    .select("role")
                    .eq("user_id", userId)
                    .single();
                if (cancelled || error || !data) return;
                const role = (data as any).role as "student" | "tutor" | "staff";
                setUserRole(role);
                writeRoleCache(userId, role, Date.now());
            } catch {
                /* keep cached role */
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [userId]);

    useEffect(() => {
        fetchNotes();
    }, [fetchNotes]);

    useEffect(() => {
        if (notesCountRef.current > 0) fetchStats();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId, notes.length]);

    useEffect(() => {
        let focusTimer: ReturnType<typeof setTimeout>;
        const handleFocus = () => {
            clearTimeout(focusTimer);
            focusTimer = setTimeout(() => {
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
            }, 1500);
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

            const hasLiked = bookmarkedItems.includes(noteId);

            setBookmarkedItems((prev) =>
                hasLiked ? prev.filter((id) => id !== noteId) : [...prev, noteId],
            );
            setLikeCounts((prev) => ({
                ...prev,
                [noteId]: Math.max((prev[noteId] || 0) + (hasLiked ? -1 : 1), 0),
            }));

            try {
                if (hasLiked) {
                    const { error } = await supabase
                        .from("note_likes")
                        .delete()
                        .eq("note_id", noteId)
                        .eq("user_id", userId);
                    if (error) throw error;
                } else {
                    const { error } = await supabase
                        .from("note_likes")
                        .insert([{ note_id: noteId, user_id: userId }]);
                    if (error) throw error;
                }
                invalidateStatsCache(userId);
            } catch (error) {
                setBookmarkedItems((prev) =>
                    hasLiked ? [...prev, noteId] : prev.filter((id) => id !== noteId),
                );
                setLikeCounts((prev) => ({
                    ...prev,
                    [noteId]: Math.max((prev[noteId] || 0) + (hasLiked ? 1 : -1), 0),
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
        userRole,
    };
}