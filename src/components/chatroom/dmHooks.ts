// src/components/chatroom/dmHooks.ts
// ─────────────────────────────────────────────────────────────
// Composer for the DM system.
// All logic lives in ./dm/* — this file just stitches the
// 4 sub-hooks together and returns the same shape `useDMData`
// has always returned. No external API change.
// ─────────────────────────────────────────────────────────────
import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "@/lib/supabaseClient";
import { getCached, setCached, fetchCached } from "./chatCache";
import { CK, TTL, type DMTimelineItem, type InteractionTemplate } from "./types";
import { dmCacheKeys } from "./dm/dmCache";
import { useDMThreads } from "./dm/dmThreads";
import { useDMMessages } from "./dm/dmMessages";
import { useDMInteractions } from "./dm/dmInteractions";
import { useDMBank } from "./dm/dmBank";
import { useDMRealtime } from "./dm/dmRealtime";

// Re-export the snapshot types for external callers (DMPanel etc.)
export type { QuestionSnapshot, ChallengeSnapshot } from "./dm/dmTypes";

export function useDMData(currentUserId: string | undefined) {
    const [templates, setTemplates] = useState<InteractionTemplate[]>([]);
    const [suggestedUsers, setSuggestedUsers] = useState<
        Array<{ user_id: string; name: string; avatar_url: string | null }>
    >([]);
    const [visibilityTick, setVisibilityTick] = useState(0);

    // Timeline ref — shared between messages hook, threads hook (read marker),
    // and realtime hook.
    const timelineMapRef = useRef<Record<string, DMTimelineItem[]>>({});

    // ── Messages hook (timeline + send/edit/delete) ───────────
    const {
        timelineMap, setTimelineMap,
        loadThreadTimeline,
        sendDMMessage, editDMMessage, deleteDMMessage,
    } = useDMMessages({ currentUserId, timelineMapRef });

    // ── Threads hook (list + open/close + mark read + ticks) ──
    const {
        threads, threadsLoaded, activeThreadId, activeThread,
        unreadCountByThread, readByOtherMap,
        loadThreads, openThread, closeThread, ensureThread, markThreadRead,
        setThreads, setUnreadCountByThread, setReadByOtherMap,
        getMessageTickState,
        syncReadForThread,
        markThreadReadIfActive,
    } = useDMThreads({
        currentUserId,
        getTimeline: (threadId) => timelineMapRef.current[threadId] || [],
        loadThreadTimeline,
    });

    // openThread now handles mark-read after the timeline resolves
    // (see dmThreads.ts). Keep the wrapper name so callers don't change.
    const openThreadAndMark = useCallback((
        threadId: string,
        seedThread?: any,
        seedOtherUser?: { user_id: string; name: string; avatar_url: string | null }
    ) => {
        openThread(threadId, seedThread, seedOtherUser);
    }, [openThread]);

    // ── Interactions hook ─────────────────────────────────────
    const {
        sendInteraction, sendQuestion, sendChallenge,
        respondToInteraction, dismissInteraction,
    } = useDMInteractions({ currentUserId, templates });

    // ── Bank hook (question + challenge fetchers) ─────────────
    const { fetchRandomQuestion, fetchRandomChallenge } = useDMBank();

    // ── Realtime (one channel per user) ───────────────────────
    useDMRealtime({
        currentUserId,
        threads,
        activeThreadId,
        timelineMapRef,
        setTimelineMap,
        setThreads,
        setUnreadCountByThread,
        setReadByOtherMap,
        visibilityTick,
        // NEW — kept alive across thread switches by the hook itself
        markThreadReadIfActive,
        syncReadForThread,
    });

    // ── Templates load ────────────────────────────────────────
    const loadTemplates = useCallback(async () => {
        try {
            const rows = await fetchCached<InteractionTemplate[]>(
                dmCacheKeys.templates(),
                async () => {
                    const { data, error } = await supabase
                        .from("interaction_templates")
                        .select("id, type, title, body, image_url, payload, is_active")
                        .eq("is_active", true);
                    if (error) throw error;
                    return (data || []) as InteractionTemplate[];
                },
                { ttl: TTL.TEMPLATES, revalidate: true }
            );
            if (rows?.length) setTemplates(rows);
        } catch (err) {
            console.warn("[dm] templates fetch failed:", err);
        }
    }, []);

    // ── Suggested users ───────────────────────────────────────
    const loadSuggestedUsers = useCallback(async () => {
        if (!currentUserId) return;
        const cacheKey = dmCacheKeys.suggestedUsers(currentUserId);
        const cached = getCached<Array<{ user_id: string; name: string; avatar_url: string | null }>>(cacheKey);
        if (cached) setSuggestedUsers(cached);
        try {
            const rows = await fetchCached(
                cacheKey,
                async () => {
                    const { data, error } = await supabase
                        .from("profiles")
                        .select("user_id, name, avatar_url")
                        .neq("user_id", currentUserId)
                        .order("name", { ascending: true })
                        .limit(10);
                    if (error) throw error;
                    return (data || []) as Array<{ user_id: string; name: string; avatar_url: string | null }>;
                },
                { ttl: TTL.SUGGESTED_USERS, revalidate: true }
            );
            if (rows) setSuggestedUsers(rows);
        } catch (err) {
            console.warn("[dm] suggested users fetch failed:", err);
        }
    }, [currentUserId]);

    const searchUsers = useCallback(async (q: string) => {
        if (!currentUserId || !q.trim()) return [];
        const { data, error } = await supabase
            .from("profiles")
            .select("user_id, name, avatar_url")
            .neq("user_id", currentUserId)
            .ilike("name", `%${q.trim()}%`)
            .limit(20);
        if (error) return [];
        return (data || []) as Array<{ user_id: string; name: string; avatar_url: string | null }>;
    }, [currentUserId]);

    // ── Init ──────────────────────────────────────────────────
    useEffect(() => {
        if (!currentUserId) return;
        loadTemplates();
        loadThreads();
        loadSuggestedUsers();
    }, [currentUserId, loadTemplates, loadThreads, loadSuggestedUsers]);

    // ── Timeline visibility bump ──────────────────────────────
    useEffect(() => {
        const onVis = () => {
            if (!document.hidden) setVisibilityTick((t) => t + 1);
        };
        document.addEventListener("visibilitychange", onVis);
        return () => document.removeEventListener("visibilitychange", onVis);
    }, []);

    // ── Same return shape — external API unchanged ────────────
    return {
        threads, threadsLoaded,
        activeThreadId, activeThread,
        timelineMap, templates,
        suggestedUsers,
        unreadCountByThread,
        readByOtherMap,
        activeTimeline: activeThreadId ? (timelineMap[activeThreadId] || []) : [],
        openThread: openThreadAndMark,
        closeThread,
        ensureThread, loadThreads,
        sendDMMessage, sendInteraction,
        editDMMessage, deleteDMMessage,
        sendQuestion, sendChallenge,
        fetchRandomQuestion, fetchRandomChallenge,
        respondToInteraction, dismissInteraction,
        markThreadRead,
        /** NEW — mark the active thread read if a message just arrived. */
        markThreadReadIfActive,
        /** NEW — reconcile one thread's read state from chat_reads. */
        syncReadForThread,
        searchUsers,
        /** Tick state for own messages: 'sent' (grey) or 'read' (blue). */
        getMessageTickState,
    };
}