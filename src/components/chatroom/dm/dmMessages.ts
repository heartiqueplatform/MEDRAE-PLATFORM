// src/components/chatroom/dm/dmMessages.ts
// ─────────────────────────────────────────────────────────────
// Timeline (messages + interactions merged) + send/edit/delete.
// ─────────────────────────────────────────────────────────────
import { useState, useRef, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabaseClient";
import { haptic } from "@/lib/haptics";
import { toast } from "@/hooks/use-toast";
import { getCached, setCached, fetchCached } from "../chatCache";
import { CK, TTL, type DMMessage, type DMTimelineItem, type PersonalInteraction } from "../types";
import { dmCacheKeys, mergeTimeline, insertSorted } from "./dmCache";

const vibrate = (ms = 30) => { try { haptic(ms); } catch { /* ignore */ } };

export interface UseDMMessagesArgs {
    currentUserId: string | undefined;
    timelineMapRef: React.MutableRefObject<Record<string, DMTimelineItem[]>>;
}

export function useDMMessages({ currentUserId, timelineMapRef }: UseDMMessagesArgs) {
    const [timelineMap, setTimelineMap] = useState<Record<string, DMTimelineItem[]>>({});
    const messagesLoadedRef = useRef<Set<string>>(new Set());

    useEffect(() => { timelineMapRef.current = timelineMap; }, [timelineMap, timelineMapRef]);

    // ── Load timeline ─────────────────────────────────────────
    const loadThreadTimeline = useCallback(async (threadId: string) => {
        if (messagesLoadedRef.current.has(threadId)) return;
        messagesLoadedRef.current.add(threadId);

        const msgKey = dmCacheKeys.messages(threadId);
        const intKey = dmCacheKeys.interactions(threadId);
        const cachedMsgs = getCached<DMMessage[]>(msgKey);
        const cachedInts = getCached<PersonalInteraction[]>(intKey);
        if (cachedMsgs || cachedInts) {
            const merged = mergeTimeline(cachedMsgs || [], cachedInts || []);
            setTimelineMap((p) => ({ ...p, [threadId]: merged }));
        }

        try {
            const [msgs, ints] = await Promise.all([
                fetchCached<DMMessage[]>(
                    msgKey,
                    async () => {
                        const { data, error } = await supabase
                            .from("dm_messages")
                            .select("id, thread_id, sender_id, content, reply_to_id, deleted, created_at, edited_at, original_content")
                            .eq("thread_id", threadId)
                            .order("created_at", { ascending: true })
                            .limit(200);
                        if (error) throw error;
                        return (data || []) as DMMessage[];
                    },
                    { ttl: TTL.DM_MESSAGES, revalidate: true }
                ),
                fetchCached<PersonalInteraction[]>(
                    intKey,
                    async () => {
                        const { data, error } = await supabase
                            .from("personal_interactions")
                            .select("id, sender_id, recipient_id, thread_id, type, template_id, payload, response, status, created_at, responded_at, read_at")
                            .eq("thread_id", threadId)
                            .order("created_at", { ascending: true })
                            .limit(200);
                        if (error) throw error;
                        return (data || []) as PersonalInteraction[];
                    },
                    { ttl: TTL.DM_INTERACTIONS, revalidate: true }
                ),
            ]);
            const merged = mergeTimeline(msgs || [], ints || []);
            setTimelineMap((p) => ({ ...p, [threadId]: merged }));
            setCached(msgKey, msgs || [], TTL.DM_MESSAGES);
            setCached(intKey, ints || [], TTL.DM_INTERACTIONS);
        } catch (err) {
            console.warn("[dm] timeline fetch failed:", err);
            messagesLoadedRef.current.delete(threadId);
        }
    }, []);

    // ── Send message — optimistic ─────────────────────────────
    const sendDMMessage = useCallback(async (
        threadId: string,
        content: string,
        replyToId?: number | null
    ) => {
        if (!currentUserId || !content.trim()) return;

        const trimmed = content.trim();
        const tempId = -Date.now();
        const nowIso = new Date().toISOString();

        const optimistic: DMMessage = {
            id: tempId,
            thread_id: threadId,
            sender_id: currentUserId,
            content: trimmed,
            reply_to_id: replyToId || null,
            deleted: false,
            created_at: nowIso,
            __pending: true,
        };

        setTimelineMap((prev) => {
            const cur = prev[threadId] || [];
            const next = insertSorted(cur, { kind: "text", data: optimistic });
            return { ...prev, [threadId]: next };
        });

        const { data: inserted, error } = await supabase
            .from("dm_messages")
            .insert([{
                thread_id: threadId,
                sender_id: currentUserId,
                content: trimmed,
                reply_to_id: replyToId || null,
            }])
            .select("id, thread_id, sender_id, content, reply_to_id, deleted, created_at")
            .single();

        if (error) {
            console.error("[dm] sendDMMessage failed:", error);
            try { localStorage.setItem("dm_last_error", JSON.stringify(error)); } catch { }
            toast({ title: "Message failed", description: error.message, variant: "destructive" });
            setTimelineMap((prev) => {
                const cur = prev[threadId] || [];
                return {
                    ...prev,
                    [threadId]: cur.filter((i) =>
                        !(i.kind === "text" && i.data.id === tempId)
                    ),
                };
            });
            return;
        }

        const real = inserted as DMMessage;
        setTimelineMap((prev) => {
            const cur = prev[threadId] || [];
            const withoutTemp = cur.filter((i) =>
                !(i.kind === "text" && i.data.id === tempId)
            );
            const hasReal = withoutTemp.some((i) =>
                i.kind === "text" && i.data.id === real.id
            );
            const next = hasReal
                ? withoutTemp
                : insertSorted(withoutTemp, { kind: "text", data: real });
            setCached(
                dmCacheKeys.messages(threadId),
                next.filter((i) => i.kind === "text").map((i) => (i as any).data),
                TTL.DM_MESSAGES
            );
            return { ...prev, [threadId]: next };
        });

        try {
            await supabase.from("dm_threads")
                .update({ last_message_at: nowIso })
                .eq("id", threadId);
        } catch { /* ignore */ }
        try {
            await supabase.from("chat_reads").upsert(
                {
                    user_id: currentUserId,
                    scope: "dm",
                    scope_id: threadId,
                    last_read_message_id: real.id,
                    updated_at: nowIso,
                },
                { onConflict: "user_id,scope,scope_id" }
            );
        } catch { /* ignore */ }

        vibrate(40);
    }, [currentUserId]);

    // ── Edit ──────────────────────────────────────────────────
    const editDMMessage = useCallback(async (
        threadId: string,
        id: number,
        newContent: string
    ) => {
        if (!currentUserId || !newContent.trim()) return;
        const trimmed = newContent.trim();
        try {
            const { data: existing, error: readErr } = await supabase
                .from("dm_messages")
                .select("content, original_content")
                .eq("id", id)
                .eq("sender_id", currentUserId)
                .maybeSingle();
            if (readErr) throw readErr;
            if (!existing) {
                toast({ title: "Could not edit", description: "Message not found.", variant: "destructive" });
                return;
            }
            const originalContent = (existing as any).original_content ?? (existing as any).content;
            const editedAt = new Date().toISOString();

            const { error } = await supabase
                .from("dm_messages")
                .update({
                    content: trimmed,
                    original_content: originalContent,
                    edited_at: editedAt,
                })
                .eq("id", id)
                .eq("sender_id", currentUserId);
            if (error) {
                console.error("[dm] editDMMessage failed:", error);
                toast({ title: "Could not edit", description: error.message, variant: "destructive" });
                return;
            }

            setTimelineMap((prev) => {
                const cur = prev[threadId] || [];
                const next = cur.map((i) => {
                    if (i.kind !== "text" || i.data.id !== id) return i;
                    return {
                        kind: "text" as const,
                        data: {
                            ...i.data,
                            content: trimmed,
                            original_content: originalContent,
                            edited_at: editedAt,
                        },
                    };
                });
                setCached(
                    dmCacheKeys.messages(threadId),
                    next.filter((i) => i.kind === "text").map((i) => (i as any).data),
                    TTL.DM_MESSAGES
                );
                return { ...prev, [threadId]: next };
            });
            vibrate(30);
        } catch (err: any) {
            console.error("[dm] editDMMessage threw:", err);
            toast({ title: "Could not edit", description: err?.message || "Try again", variant: "destructive" });
        }
    }, [currentUserId]);

    // ── Delete ────────────────────────────────────────────────
    const deleteDMMessage = useCallback(async (
        threadId: string,
        id: number
    ) => {
        if (!currentUserId) return;
        try {
            const { error } = await supabase
                .from("dm_messages")
                .update({
                    content: "This message was deleted",
                    deleted: true,
                })
                .eq("id", id)
                .eq("sender_id", currentUserId);
            if (error) {
                console.error("[dm] deleteDMMessage failed:", error);
                toast({ title: "Could not delete", description: error.message, variant: "destructive" });
                return;
            }

            setTimelineMap((prev) => {
                const cur = prev[threadId] || [];
                const next = cur.map((i) => {
                    if (i.kind !== "text" || i.data.id !== id) return i;
                    return {
                        kind: "text" as const,
                        data: {
                            ...i.data,
                            content: "This message was deleted",
                            deleted: true,
                        },
                    };
                });
                setCached(
                    dmCacheKeys.messages(threadId),
                    next.filter((i) => i.kind === "text").map((i) => (i as any).data),
                    TTL.DM_MESSAGES
                );
                return { ...prev, [threadId]: next };
            });
            vibrate(30);
        } catch (err: any) {
            console.error("[dm] deleteDMMessage threw:", err);
            toast({ title: "Could not delete", description: err?.message || "Try again", variant: "destructive" });
        }
    }, [currentUserId]);

    return {
        timelineMap, setTimelineMap,
        loadThreadTimeline,
        sendDMMessage, editDMMessage, deleteDMMessage,
    };
}