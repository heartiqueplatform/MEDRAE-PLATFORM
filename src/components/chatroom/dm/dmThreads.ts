// src/components/chatroom/dm/dmThreads.ts
// ─────────────────────────────────────────────────────────────
// Thread list + open/close + mark-read.
// ─────────────────────────────────────────────────────────────
import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { supabase } from "@/lib/supabaseClient";
import { haptic } from "@/lib/haptics";
import { toast } from "@/hooks/use-toast";
import { getCached, setCached, fetchCached, invalidateCached } from "../chatCache";
import { CK, TTL, type DMThread, type DMThreadSummary, type DMMessage } from "../types";
import { dmCacheKeys, type MessageTickState } from "./dmCache";
import { orderPair } from "./dmTypes";

export interface UseDMThreadsArgs {
    currentUserId: string | undefined;
    getTimeline: (threadId: string) => any[];
    loadThreadTimeline: (threadId: string) => Promise<void> | void;
}

export function useDMThreads({
    currentUserId,
    getTimeline,
    loadThreadTimeline,
}: UseDMThreadsArgs) {
    const [threads, setThreads] = useState<DMThreadSummary[]>([]);
    const [threadsLoaded, setThreadsLoaded] = useState(false);
    const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
    const [unreadCountByThread, setUnreadCountByThread] = useState<Record<string, number>>({});
    const [readByOtherMap, setReadByOtherMap] = useState<Record<string, number>>({});

    const threadsLoadedRef = useRef(false);
    const creatingThreadRef = useRef<Map<string, Promise<DMThread>>>(new Map());
    const lastReadByThreadRef = useRef<Map<string, number>>(new Map());

    // ── Monotonic merge helper for readByOtherMap ─────────────
    // Read position can only go up. Never regress to a stale value.
    const mergeReadByOther = useCallback((incoming: Record<string, number>) => {
        if (Object.keys(incoming).length === 0) return;
        setReadByOtherMap((prev) => {
            const next = { ...prev };
            let changed = false;
            for (const [threadId, readId] of Object.entries(incoming)) {
                if (typeof readId !== "number") continue;
                const cur = prev[threadId] ?? 0;
                if (readId > cur) {
                    next[threadId] = readId;
                    changed = true;
                }
            }
            return changed ? next : prev;
        });
    }, []);

    // ── Fetch chat_reads for a single thread (the OTHER user's row) ──
    // Called on openThread so a missed realtime event / refreshed tab
    // still converges to the correct read position.
    const syncReadForThread = useCallback(async (threadId: string) => {
        if (!currentUserId) return;
        try {
            const { data, error } = await supabase
                .from("chat_reads")
                .select("user_id, last_read_message_id")
                .eq("scope", "dm")
                .eq("scope_id", threadId);
            if (error) throw error;
            let otherLast = 0;
            let myLast = 0;
            (data || []).forEach((r: any) => {
                if (typeof r?.last_read_message_id !== "number") return;
                if (r.user_id === currentUserId) myLast = r.last_read_message_id;
                else otherLast = Math.max(otherLast, r.last_read_message_id);
            });
            if (myLast > 0) lastReadByThreadRef.current.set(threadId, myLast);
            if (otherLast > 0) mergeReadByOther({ [threadId]: otherLast });
        } catch (err) {
            console.warn("[dm] syncReadForThread failed:", err);
        }
    }, [currentUserId, mergeReadByOther]);

    // ── Load threads ──────────────────────────────────────────
    const loadThreads = useCallback(async () => {
        if (!currentUserId) return;
        const cacheKey = dmCacheKeys.threads(currentUserId);
        const cached = getCached<DMThreadSummary[]>(cacheKey);
        if (cached?.length) {
            setThreads(cached);
            threadsLoadedRef.current = true;
            setThreadsLoaded(true);
        }

        try {
            const summaries = await fetchCached<DMThreadSummary[]>(
                cacheKey,
                async () => {
                    const { data: tRows, error: tErr } = await supabase
                        .from("dm_threads")
                        .select("id, user_a, user_b, last_message_at, created_at")
                        .or(`user_a.eq.${currentUserId},user_b.eq.${currentUserId}`)
                        .order("last_message_at", { ascending: false });
                    if (tErr) throw tErr;
                    const threadsRaw = (tRows || []) as DMThread[];
                    if (threadsRaw.length === 0) return [];

                    const otherIds = Array.from(new Set(
                        threadsRaw.map((t) => t.user_a === currentUserId ? t.user_b : t.user_a)
                    ));
                    const { data: pRows, error: pErr } = await supabase
                        .from("profiles")
                        .select("user_id, name, avatar_url")
                        .in("user_id", otherIds);
                    if (pErr) throw pErr;
                    const profileMap = new Map<string, { name: string; avatar_url: string | null }>();
                    (pRows || []).forEach((p: any) =>
                        profileMap.set(p.user_id, { name: p.name || "Unknown", avatar_url: p.avatar_url ?? null })
                    );

                    const threadIds = threadsRaw.map((t) => t.id);
                    const { data: mRows } = await supabase
                        .from("dm_messages")
                        .select("id, thread_id, sender_id, content, created_at")
                        .in("thread_id", threadIds)
                        .order("created_at", { ascending: false })
                        .limit(threadIds.length * 3);
                    const lastPerThread = new Map<string, any>();
                    (mRows || []).forEach((m: any) => {
                        if (!lastPerThread.has(m.thread_id)) lastPerThread.set(m.thread_id, m);
                    });

                    const { data: rRows } = await supabase
                        .from("chat_reads")
                        .select("scope_id, last_read_message_id, user_id")
                        .eq("scope", "dm")
                        .in("scope_id", threadIds);
                    const lastReadMap = new Map<string, number>();
                    const otherReadMap: Record<string, number> = {};
                    (rRows || []).forEach((r: any) => {
                        if (!r?.scope_id || typeof r.last_read_message_id !== "number") return;
                        if (r.user_id === currentUserId) {
                            lastReadMap.set(r.scope_id, r.last_read_message_id);
                        } else {
                            otherReadMap[r.scope_id] = r.last_read_message_id;
                        }
                    });
                    lastReadByThreadRef.current = lastReadMap;

                    // ── MONOTONIC update — never overwrite a newer value ──
                    mergeReadByOther(otherReadMap);

                    const unreadMap: Record<string, number> = {};
                    if (threadIds.length > 0) {
                        const { data: recent } = await supabase
                            .from("dm_messages")
                            .select("thread_id, id")
                            .in("thread_id", threadIds)
                            .order("created_at", { ascending: false })
                            .limit(threadIds.length * 50);
                        const counts: Record<string, number> = {};
                        (recent || []).forEach((m: any) => {
                            const lastRead = lastReadMap.get(m.thread_id) ?? 0;
                            if (m.id > lastRead) {
                                counts[m.thread_id] = (counts[m.thread_id] || 0) + 1;
                            }
                        });
                        Object.assign(unreadMap, counts);
                    }

                    return threadsRaw.map((t): DMThreadSummary => {
                        const otherId = t.user_a === currentUserId ? t.user_b : t.user_a;
                        const profile = profileMap.get(otherId);
                        const lastMsg = lastPerThread.get(t.id);
                        return {
                            thread: t,
                            other_user_id: otherId,
                            other_user_name: profile?.name || "Unknown",
                            other_user_avatar: profile?.avatar_url ?? null,
                            last_message_preview: lastMsg?.content
                                ? (lastMsg.sender_id === currentUserId ? "You: " : "") + lastMsg.content
                                : "No messages yet",
                            last_message_at: lastMsg?.created_at || t.last_message_at || t.created_at,
                            unread_count: unreadMap[t.id] || 0,
                        };
                    });
                },
                { ttl: TTL.DM_THREADS, revalidate: true }
            );
            if (summaries) {
                setThreads(summaries);
                setCached(cacheKey, summaries, TTL.DM_THREADS);
                const map: Record<string, number> = {};
                summaries.forEach((s) => { map[s.thread.id] = s.unread_count || 0; });
                setUnreadCountByThread(map);
            }
            threadsLoadedRef.current = true;
            setThreadsLoaded(true);
        } catch (err) {
            console.warn("[dm] threads fetch failed:", err);
            threadsLoadedRef.current = true;
            setThreadsLoaded(true);
        }
    }, [currentUserId, mergeReadByOther]);

    // ── markThreadRead — writes our own chat_reads row ────────
    // Returns the last message id that was marked, or null.
    const markThreadRead = useCallback(async (threadId: string): Promise<number | null> => {
        if (!currentUserId) return null;
        const timeline = getTimeline(threadId) || [];
        const lastText = [...timeline].reverse().find((i) => i.kind === "text") as
            | { kind: "text"; data: DMMessage } | undefined;
        if (!lastText) return null;
        const lastId = lastText.data.id;
        if (lastId <= 0) return null;
        // Skip if we already marked this exact id
        const prevMarked = lastReadByThreadRef.current.get(threadId) ?? 0;
        if (lastId <= prevMarked) return lastId;
        try {
            await supabase.from("chat_reads").upsert(
                {
                    user_id: currentUserId,
                    scope: "dm",
                    scope_id: threadId,
                    last_read_message_id: lastId,
                    updated_at: new Date().toISOString(),
                },
                { onConflict: "user_id,scope,scope_id" }
            );
            setUnreadCountByThread((prev) => ({ ...prev, [threadId]: 0 }));
            setThreads((prev) => prev.map((t) =>
                t.thread.id === threadId ? { ...t, unread_count: 0 } : t
            ));
            lastReadByThreadRef.current.set(threadId, lastId);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("chat-reads-updated"));
            }
            return lastId;
        } catch (err) {
            console.warn("[dm] mark read failed:", err);
            return null;
        }
    }, [currentUserId, getTimeline]);

    // ── openThread ────────────────────────────────────────────
    // Seeds readByOtherMap from chat_reads for this thread, loads the
    // timeline, and marks our own read position AFTER the timeline
    // resolves (no fixed timer).
    const openThread = useCallback((
        threadId: string,
        seedThread?: DMThread,
        seedOtherUser?: { user_id: string; name: string; avatar_url: string | null }
    ) => {
        if (seedThread && seedOtherUser) {
            setThreads((prev) => {
                if (prev.some((t) => t.thread.id === seedThread.id)) return prev;
                const now = new Date().toISOString();
                const summary: DMThreadSummary = {
                    thread: seedThread,
                    other_user_id: seedOtherUser.user_id,
                    other_user_name: seedOtherUser.name,
                    other_user_avatar: seedOtherUser.avatar_url,
                    last_message_preview: "No messages yet",
                    last_message_at: seedThread.last_message_at || now,
                    unread_count: 0,
                };
                return [summary, ...prev];
            });
        }
        setActiveThreadId(threadId);

        // Seed read state from chat_reads so ticks are correct even
        // if we missed a realtime event or just refreshed the tab.
        void syncReadForThread(threadId);

        // Load timeline, THEN mark our read position.
        Promise.resolve(loadThreadTimeline(threadId))
            .then(() => markThreadRead(threadId))
            .catch(() => { /* timeline failure handled upstream */ });
    }, [loadThreadTimeline, markThreadRead, syncReadForThread]);

    const closeThread = useCallback(() => setActiveThreadId(null), []);

    // ── markThreadReadIfActive ────────────────────────────────
    // Called by the realtime layer when a new incoming message arrives
    // while the user is looking at the thread. Marks it read if the
    // tab is visible.
    const markThreadReadIfActive = useCallback((threadId: string) => {
        if (!activeThreadId || activeThreadId !== threadId) return;
        if (typeof document !== "undefined" && document.hidden) return;
        void markThreadRead(threadId);
    }, [activeThreadId, markThreadRead]);

    const ensureThread = useCallback(async (otherUserId: string): Promise<DMThread | null> => {
        if (!currentUserId || !otherUserId || otherUserId === currentUserId) return null;
        const [a, b] = orderPair(currentUserId, otherUserId);

        const existing = threads.find(
            (t) => (t.thread.user_a === a && t.thread.user_b === b)
        );
        if (existing) return existing.thread;

        const key = `${a}|${b}`;
        if (creatingThreadRef.current.has(key)) {
            return creatingThreadRef.current.get(key)!;
        }

        const p = (async () => {
            const { data: found, error: fErr } = await supabase
                .from("dm_threads")
                .select("id, user_a, user_b, last_message_at, created_at")
                .eq("user_a", a)
                .eq("user_b", b)
                .maybeSingle();
            if (fErr && fErr.code !== "PGRST116") throw fErr;
            if (found) return found as DMThread;

            const { data: created, error: cErr } = await supabase
                .from("dm_threads")
                .insert([{ user_a: a, user_b: b }])
                .select("id, user_a, user_b, last_message_at, created_at")
                .single();
            if (cErr) throw cErr;
            return created as DMThread;
        })();

        creatingThreadRef.current.set(key, p);
        try {
            const thread = await p;
            invalidateCached(dmCacheKeys.threads(currentUserId));
            loadThreads();
            return thread;
        } catch (err: any) {
            console.error("[dm] ensureThread failed:", err);
            toast({
                title: "Could not start chat",
                description: err?.message || "Try again",
                variant: "destructive",
            });
            return null;
        } finally {
            creatingThreadRef.current.delete(key);
        }
    }, [currentUserId, threads, loadThreads]);

    const activeThread = useMemo(
        () => activeThreadId ? threads.find((t) => t.thread.id === activeThreadId) || null : null,
        [threads, activeThreadId]
    );

    const getMessageTickState = useCallback((threadId: string, messageId: number): MessageTickState => {
        const otherRead = readByOtherMap[threadId] ?? 0;
        return messageId <= otherRead ? "read" : "sent";
    }, [readByOtherMap]);

    // keep the unused-import linter quiet — CK / useEffect may be used by
    // future callers; nothing to do here.
    useEffect(() => { /* no-op: keeps hook order stable */ }, []);

    return {
        threads, threadsLoaded, activeThreadId, activeThread, unreadCountByThread,
        readByOtherMap,
        loadThreads, openThread, closeThread, ensureThread, markThreadRead,
        setThreads, setUnreadCountByThread, setReadByOtherMap,
        getMessageTickState,
        // New: exposed for dmHooks + dmRealtime
        syncReadForThread,
        markThreadReadIfActive,
    };
}