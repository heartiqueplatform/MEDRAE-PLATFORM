// src/components/chatroom/dm/dmRealtime.ts
// ─────────────────────────────────────────────────────────────
// Realtime subscriptions for the DM system.
//   • dm_messages INSERT + UPDATE                       (channel 1)
//   • personal_interactions INSERT + UPDATE             (channel 2)
//   • chat_reads INSERT + UPDATE, filtered to active thread (channel 3)
//
// Channel 3 is scoped with `filter: scope_id=eq.<activeThreadId>` so
// realtime egress is proportional to reads on the ONE thread the user
// has open — not every read across every thread. It re-subscribes
// when activeThreadId changes (cheap, one channel per active thread).
//
// activeThreadId is kept in a ref for the long-lived msg/int channels
// so those never tear down on thread switches.
// ─────────────────────────────────────────────────────────────
import { useEffect, useRef } from "react";
import { supabase } from "@/lib/supabaseClient";
import { playSound } from "@/lib/soundManager";
import { setCached } from "../chatCache";
import { TTL, type DMMessage, type PersonalInteraction, type DMThreadSummary, type DMTimelineItem } from "../types";
import { dmCacheKeys, insertSorted } from "./dmCache";

export interface UseDMRealtimeArgs {
    currentUserId: string | undefined;
    threads: DMThreadSummary[];
    activeThreadId: string | null;
    timelineMapRef: React.MutableRefObject<Record<string, DMTimelineItem[]>>;
    setTimelineMap: React.Dispatch<React.SetStateAction<Record<string, DMTimelineItem[]>>>;
    setThreads: React.Dispatch<React.SetStateAction<DMThreadSummary[]>>;
    setUnreadCountByThread: React.Dispatch<React.SetStateAction<Record<string, number>>>;
    setReadByOtherMap: React.Dispatch<React.SetStateAction<Record<string, number>>>;
    visibilityTick: number;
    markThreadReadIfActive?: (threadId: string) => void;
    syncReadForThread?: (threadId: string) => void | Promise<void>;
}

export function useDMRealtime({
    currentUserId, threads, activeThreadId, timelineMapRef,
    setTimelineMap, setThreads, setUnreadCountByThread, setReadByOtherMap,
    visibilityTick,
    markThreadReadIfActive,
    syncReadForThread,
}: UseDMRealtimeArgs) {
    // Refs so long-lived channel handlers read the latest values without
    // forcing a channel teardown.
    const myThreadIdsRef = useRef<Set<string>>(new Set());
    const activeThreadIdRef = useRef<string | null>(activeThreadId);
    const markReadRef = useRef<typeof markThreadReadIfActive>(markThreadReadIfActive);
    const syncReadRef = useRef<typeof syncReadForThread>(syncReadForThread);

    useEffect(() => {
        myThreadIdsRef.current = new Set(threads.map((t) => t.thread.id));
    }, [threads]);

    useEffect(() => { activeThreadIdRef.current = activeThreadId; }, [activeThreadId]);
    useEffect(() => { markReadRef.current = markThreadReadIfActive; }, [markThreadReadIfActive]);
    useEffect(() => { syncReadRef.current = syncReadForThread; }, [syncReadForThread]);

    // On visibility bump (tab came back), reconcile read state for the
    // active thread — catches any read that happened while hidden.
    useEffect(() => {
        if (visibilityTick === 0) return;
        const tid = activeThreadIdRef.current;
        if (!tid) return;
        try { void syncReadRef.current?.(tid); } catch { /* ignore */ }
    }, [visibilityTick]);

    // On thread switch, also reconcile once (cheap — one SELECT).
    useEffect(() => {
        if (!activeThreadId) return;
        try { void syncReadRef.current?.(activeThreadId); } catch { /* ignore */ }
    }, [activeThreadId]);

    // ── Long-lived channels: dm_messages + personal_interactions ──
    // Deps: ONLY currentUserId. activeThreadId is read from a ref.
    useEffect(() => {
        if (!currentUserId) return;

        // ── CHANNEL 1: dm_messages ────────────────────────────
        const msgChannel = supabase
            .channel(`dm-messages-${currentUserId}`)
            .on(
                "postgres_changes",
                { event: "INSERT", schema: "public", table: "dm_messages" },
                (payload) => {
                    const m = payload.new as any;
                    if (!m || !m.thread_id) return;
                    if (!myThreadIdsRef.current.has(m.thread_id)) return;

                    const current = timelineMapRef.current[m.thread_id] || [];
                    if (current.some((i) => i.kind === "text" && i.data.id === m.id)) return;

                    const newMessage: DMMessage = {
                        id: m.id,
                        thread_id: m.thread_id,
                        sender_id: m.sender_id,
                        content: m.content,
                        reply_to_id: m.reply_to_id || null,
                        deleted: m.deleted || false,
                        created_at: m.created_at,
                        edited_at: m.edited_at ?? null,
                        original_content: m.original_content ?? null,
                    };

                    setTimelineMap((prev) => {
                        const cur = prev[m.thread_id] || [];
                        const cleaned = cur.filter((i) => {
                            if (i.kind !== "text") return true;
                            if (i.data.id === m.id) return false;
                            if (
                                i.data.__pending &&
                                i.data.sender_id === m.sender_id &&
                                i.data.content === m.content
                            ) return false;
                            return true;
                        });
                        const next = insertSorted(cleaned, { kind: "text", data: newMessage });
                        setCached(
                            dmCacheKeys.messages(m.thread_id),
                            next.filter((i) => i.kind === "text").map((i) => (i as any).data),
                            TTL.DM_MESSAGES
                        );
                        return { ...prev, [m.thread_id]: next };
                    });

                    setThreads((prev) => {
                        const updated = prev.map((t) =>
                            t.thread.id === m.thread_id
                                ? {
                                    ...t,
                                    last_message_preview:
                                        (m.sender_id === currentUserId ? "You: " : "") + m.content,
                                    last_message_at: m.created_at,
                                }
                                : t
                        );
                        return [...updated].sort((a, b) =>
                            new Date(b.last_message_at).getTime() -
                            new Date(a.last_message_at).getTime()
                        );
                    });

                    const isActive = activeThreadIdRef.current === m.thread_id;
                    const isOwnMessage = m.sender_id === currentUserId;
                    if (isOwnMessage) {
                        // nothing else to do for our own message
                    } else if (isActive && !document.hidden) {
                        // We're looking at this thread → mark it read.
                        try { markReadRef.current?.(m.thread_id); } catch { /* ignore */ }
                    } else {
                        setUnreadCountByThread((prev) => ({
                            ...prev,
                            [m.thread_id]: (prev[m.thread_id] || 0) + 1,
                        }));
                        setThreads((prev) => prev.map((t) =>
                            t.thread.id === m.thread_id
                                ? { ...t, unread_count: (t.unread_count || 0) + 1 }
                                : t
                        ));
                    }

                    if (!isOwnMessage) {
                        try { playSound("notification", false); } catch { /* ignore */ }
                    }
                }
            )
            .on(
                "postgres_changes",
                { event: "UPDATE", schema: "public", table: "dm_messages" },
                (payload) => {
                    const m = payload.new as any;
                    if (!m || !m.thread_id) return;
                    if (!myThreadIdsRef.current.has(m.thread_id)) return;
                    setTimelineMap((prev) => {
                        const cur = prev[m.thread_id] || [];
                        const next = cur.map((i) => {
                            if (i.kind !== "text" || i.data.id !== m.id) return i;
                            return {
                                kind: "text" as const,
                                data: {
                                    ...i.data,
                                    content: m.content,
                                    edited_at: m.edited_at ?? i.data.edited_at ?? null,
                                    original_content: m.original_content ?? i.data.original_content ?? null,
                                    deleted: m.deleted ?? i.data.deleted ?? false,
                                },
                            };
                        });
                        setCached(
                            dmCacheKeys.messages(m.thread_id),
                            next.filter((i) => i.kind === "text").map((i) => (i as any).data),
                            TTL.DM_MESSAGES
                        );
                        return { ...prev, [m.thread_id]: next };
                    });
                }
            )
            .subscribe();

        // ── CHANNEL 2: personal_interactions ──────────────────
        const intChannel = supabase
            .channel(`dm-interactions-${currentUserId}`)
            .on(
                "postgres_changes",
                { event: "INSERT", schema: "public", table: "personal_interactions" },
                (payload) => {
                    const it = payload.new as PersonalInteraction;
                    if (!it || !it.thread_id) return;
                    if (!myThreadIdsRef.current.has(it.thread_id)) return;

                    setTimelineMap((prev) => {
                        const cur = prev[it.thread_id] || [];
                        if (cur.some((i) => i.kind === "interaction" && i.data.id === it.id)) return prev;
                        const next = insertSorted(cur, { kind: "interaction", data: it });
                        setCached(
                            dmCacheKeys.interactions(it.thread_id),
                            next.filter((i) => i.kind === "interaction").map((i) => (i as any).data),
                            TTL.DM_INTERACTIONS
                        );
                        return { ...prev, [it.thread_id]: next };
                    });

                    setThreads((prev) => {
                        const updated = prev.map((t) =>
                            t.thread.id === it.thread_id
                                ? {
                                    ...t,
                                    last_message_preview:
                                        (it.sender_id === currentUserId ? "You: " : "") + `[${it.type}]`,
                                    last_message_at: it.created_at,
                                }
                                : t
                        );
                        return [...updated].sort((a, b) =>
                            new Date(b.last_message_at).getTime() -
                            new Date(a.last_message_at).getTime()
                        );
                    });

                    if (it.sender_id !== currentUserId && activeThreadIdRef.current !== it.thread_id) {
                        setUnreadCountByThread((prev) => ({
                            ...prev,
                            [it.thread_id]: (prev[it.thread_id] || 0) + 1,
                        }));
                        setThreads((prev) => prev.map((t) =>
                            t.thread.id === it.thread_id
                                ? { ...t, unread_count: (t.unread_count || 0) + 1 }
                                : t
                        ));
                        try { playSound("notification", false); } catch { /* ignore */ }
                    }
                }
            )
            .on(
                "postgres_changes",
                { event: "UPDATE", schema: "public", table: "personal_interactions" },
                (payload) => {
                    const it = payload.new as PersonalInteraction;
                    if (!it || !it.thread_id) return;
                    if (!myThreadIdsRef.current.has(it.thread_id)) return;
                    setTimelineMap((prev) => {
                        const cur = prev[it.thread_id] || [];
                        const next = cur.map((i) =>
                            i.kind === "interaction" && i.data.id === it.id
                                ? { kind: "interaction", data: { ...i.data, ...it } }
                                : i
                        );
                        setCached(
                            dmCacheKeys.interactions(it.thread_id),
                            next.filter((i) => i.kind === "interaction").map((i) => (i as any).data),
                            TTL.DM_INTERACTIONS
                        );
                        return { ...prev, [it.thread_id]: next };
                    });
                }
            )
            .subscribe();

        return () => {
            try { supabase.removeChannel(msgChannel); } catch { /* ignore */ }
            try { supabase.removeChannel(intChannel); } catch { /* ignore */ }
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentUserId]);

    // ── CHANNEL 3: chat_reads — filtered to the active thread ──
    // Separate effect. Re-subscribes on activeThreadId change. The
    // server-side filter limits events to this thread's read row only.
    useEffect(() => {
        if (!currentUserId || !activeThreadId) return;

        const applyReadRow = (r: any) => {
            if (!r) return;
            if (r.scope !== "dm") return;
            if (r.user_id === currentUserId) return;   // ignore own reads
            if (r.scope_id !== activeThreadId) return; // belt + braces
            if (typeof r.last_read_message_id !== "number") return;
            setReadByOtherMap((prev) => {
                const cur = prev[r.scope_id] ?? 0;
                if (r.last_read_message_id > cur) {
                    return { ...prev, [r.scope_id]: r.last_read_message_id };
                }
                return prev;
            });
        };

        const readsChannel = supabase
            .channel(`dm-reads-active-${currentUserId}-${activeThreadId}`)
            .on(
                "postgres_changes",
                {
                    event: "INSERT",
                    schema: "public",
                    table: "chat_reads",
                    filter: `scope_id=eq.${activeThreadId}`,
                },
                (payload) => applyReadRow(payload.new as any)
            )
            .on(
                "postgres_changes",
                {
                    event: "UPDATE",
                    schema: "public",
                    table: "chat_reads",
                    filter: `scope_id=eq.${activeThreadId}`,
                },
                (payload) => applyReadRow(payload.new as any)
            )
            .subscribe();

        return () => {
            try { supabase.removeChannel(readsChannel); } catch { /* ignore */ }
        };
    }, [currentUserId, activeThreadId, setReadByOtherMap]);
}