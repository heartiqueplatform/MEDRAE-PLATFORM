// src/components/chatroom/useUnreadDMCount.ts
// ─────────────────────────────────────────────────────────────
// Total unread DM count for the FAB badge.
//
// • Sums per-thread unread = messages after last_read_message_id
// • Cache-first (via chatCache, 30s TTL)
// • Realtime: one channel to dm_messages INSERT — increments live
// • Realtime: one channel to chat_reads UPDATE — decrements live
// • No polling.
// ─────────────────────────────────────────────────────────────
import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "@/lib/supabaseClient";
import { getCached, setCached } from "./chatCache";

const CACHE_KEY_PREFIX = "unread_dm_total_v1_";   // + userId
const CACHE_TTL = 30 * 1000;
const CHANNEL_NAME_PREFIX = "unread-dm-";

const isOffline = (): boolean =>
    typeof navigator !== "undefined" && navigator.onLine === false;

export function useUnreadDMCount(currentUserId: string | undefined): number {
    const cacheKey = currentUserId ? `${CACHE_KEY_PREFIX}${currentUserId}` : null;
    const [count, setCount] = useState<number>(() => {
        if (!cacheKey) return 0;
        const cached = getCached<number>(cacheKey);
        return cached ?? 0;
    });
    const channelsRef = useRef<ReturnType<typeof supabase.channel>[]>([]);
    const lastComputedRef = useRef<number>(Date.now());
    const unreadByThreadRef = useRef<Map<string, number>>(new Map());

    // ── Full count from DB (cache-first) ──────────────────────
    const loadFullCount = useCallback(async () => {
        if (!currentUserId || !cacheKey) return;
        if (isOffline()) return;

        try {
            const { data: tRows, error: tErr } = await supabase
                .from("dm_threads")
                .select("id")
                .or(`user_a.eq.${currentUserId},user_b.eq.${currentUserId}`);
            if (tErr) throw tErr;
            const threadIds = (tRows || []).map((t: any) => t.id);
            if (threadIds.length === 0) {
                setCount(0);
                unreadByThreadRef.current.clear();
                setCached(cacheKey, 0, CACHE_TTL);
                return;
            }

            const { data: rRows } = await supabase
                .from("chat_reads")
                .select("scope_id, last_read_message_id")
                .eq("user_id", currentUserId)
                .eq("scope", "dm")
                .in("scope_id", threadIds);
            const lastReadMap = new Map<string, number>();
            (rRows || []).forEach((r: any) => {
                if (r?.scope_id && typeof r.last_read_message_id === "number") {
                    lastReadMap.set(r.scope_id, r.last_read_message_id);
                }
            });

            const { data: mRows } = await supabase
                .from("dm_messages")
                .select("thread_id, id")
                .in("thread_id", threadIds)
                .order("created_at", { ascending: false })
                .limit(threadIds.length * 200);

            const counts = new Map<string, number>();
            let total = 0;
            (mRows || []).forEach((m: any) => {
                const lastRead = lastReadMap.get(m.thread_id) ?? 0;
                if (m.id > lastRead) {
                    counts.set(m.thread_id, (counts.get(m.thread_id) || 0) + 1);
                    total += 1;
                }
            });

            unreadByThreadRef.current = counts;
            lastComputedRef.current = Date.now();
            setCount(total);
            setCached(cacheKey, total, CACHE_TTL);
        } catch (err) {
            console.warn("[unread] full count failed:", err);
        }
    }, [currentUserId, cacheKey]);

    // ── Init ──────────────────────────────────────────────────
    useEffect(() => {
        if (!currentUserId || !cacheKey) return;
        const cached = getCached<number>(cacheKey);
        if (cached !== null && cached !== undefined) {
            setCount(cached);
        }
        void loadFullCount();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentUserId]);

    // ── Realtime ──────────────────────────────────────────────
    useEffect(() => {
        if (!currentUserId) return;
        const ch = supabase
            .channel(`${CHANNEL_NAME_PREFIX}${currentUserId}`)
            .on(
                "postgres_changes",
                { event: "INSERT", schema: "public", table: "dm_messages" },
                (payload) => {
                    const m = payload.new as any;
                    if (!m || !m.thread_id) return;
                    if (m.sender_id === currentUserId) return;
                    const prev = unreadByThreadRef.current.get(m.thread_id) || 0;
                    unreadByThreadRef.current.set(m.thread_id, prev + 1);
                    setCount((c) => {
                        const next = c + 1;
                        if (cacheKey) setCached(cacheKey, next, CACHE_TTL);
                        return next;
                    });
                }
            )
            .on(
                "postgres_changes",
                { event: "UPDATE", schema: "public", table: "chat_reads" },
                (payload) => {
                    const r = payload.new as any;
                    if (!r || r.user_id !== currentUserId) return;
                    if (r.scope !== "dm") return;
                    const prevThread = unreadByThreadRef.current.get(r.scope_id) || 0;
                    if (prevThread > 0) {
                        unreadByThreadRef.current.set(r.scope_id, 0);
                        setCount((c) => {
                            const next = Math.max(0, c - prevThread);
                            if (cacheKey) setCached(cacheKey, next, CACHE_TTL);
                            return next;
                        });
                    }
                }
            )
            .subscribe();

        channelsRef.current = [ch];

        const onVis = () => {
            if (document.hidden) return;
            if (Date.now() - lastComputedRef.current > 60 * 1000) {
                void loadFullCount();
            }
        };
        const onOnline = () => { void loadFullCount(); };
        document.addEventListener("visibilitychange", onVis);
        window.addEventListener("online", onOnline);
        return () => {
            document.removeEventListener("visibilitychange", onVis);
            window.removeEventListener("online", onOnline);
            try { supabase.removeChannel(ch); } catch { /* ignore */ }
            channelsRef.current = [];
        };
    }, [currentUserId, cacheKey, loadFullCount]);

    // ── Manual refresh signal from chat close ─────────────────
    useEffect(() => {
        if (!currentUserId) return;
        const onReadsUpdated = () => { void loadFullCount(); };
        window.addEventListener("chat-reads-updated", onReadsUpdated);
        return () => window.removeEventListener("chat-reads-updated", onReadsUpdated);
    }, [currentUserId, loadFullCount]);

    return count;
}