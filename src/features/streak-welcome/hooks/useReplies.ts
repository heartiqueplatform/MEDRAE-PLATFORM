import { useCallback, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { FETCH_TIMEOUT_MS } from "../constants";
import {
    readCachedReplies,
    writeCachedReplies,
    readQueuedReplies,
    writeQueuedReplies,
    readQueuedLikes,
    writeQueuedLikes,
    readQueuedPosts,
} from "../storage";
import type { MessageReply, QueuedReply } from "../types";
import { quickOnlineCheck } from "./useOnlineStatus";

const withTimeout = <T,>(p: PromiseLike<T>, ms: number): Promise<T> =>
    new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("timeout")), ms);
        Promise.resolve(p).then(
            (v) => { clearTimeout(timer); resolve(v); },
            (e) => { clearTimeout(timer); reject(e); }
        );
    });

const REPLY_COLS = "id,message_id,user_id,reply_text,is_anonymous,likes_count,created_at,display_name,avatar_url";

export function useReplies(userId: string | undefined) {
    const [repliesByMessage, setRepliesByMessage] = useState<Record<string, MessageReply[]>>({});
    const [loadingFor, setLoadingFor] = useState<Record<string, boolean>>({});
    const inflight = useRef<Set<string>>(new Set());

    const loadReplies = useCallback(async (messageId: string) => {
        if (inflight.current.has(messageId)) return;

        const cached = readCachedReplies(messageId);
        if (cached) {
            setRepliesByMessage((prev) => ({ ...prev, [messageId]: cached }));
        }

        if (!quickOnlineCheck()) return;

        inflight.current.add(messageId);
        setLoadingFor((prev) => ({ ...prev, [messageId]: true }));

        try {
            const q = supabase
                .from("message_replies_with_profiles")
                .select(REPLY_COLS)
                .eq("message_id", messageId)
                .limit(50);

            const { data, error } = await withTimeout(q, FETCH_TIMEOUT_MS);
            if (error || !data) return;

            const list = data as unknown as MessageReply[];
            setRepliesByMessage((prev) => ({ ...prev, [messageId]: list }));
            writeCachedReplies(messageId, list);
        } catch {
            // keep cached
        } finally {
            inflight.current.delete(messageId);
            setLoadingFor((prev) => ({ ...prev, [messageId]: false }));
        }
    }, []);
    const postReply = useCallback(
        async (messageId: string, text: string, isAnonymous: boolean): Promise<void> => {
            if (!userId) return;
            const trimmed = text.trim().slice(0, 280);
            if (!trimmed) return;

            const localId = `local-r-${Date.now()}`;
            const optimistic: MessageReply = {
                id: localId,
                message_id: messageId,
                user_id: userId,
                display_name: isAnonymous ? "Anonymous Student" : "You",
                reply_text: trimmed,
                is_anonymous: isAnonymous,
                likes_count: 0,
                created_at: new Date().toISOString(),
                avatar_url: null,
                pending: true,
            };

            setRepliesByMessage((prev) => {
                const cur = prev[messageId] ?? [];
                const next = [...cur, optimistic];
                writeCachedReplies(messageId, next.filter((r) => !r.pending));
                return { ...prev, [messageId]: next };
            });

            const queueIt = () => {
                const q = readQueuedReplies();
                q.push({
                    localId,
                    message_id: messageId,
                    user_id: userId,
                    reply_text: trimmed,
                    is_anonymous: isAnonymous,
                    created_at: optimistic.created_at,
                });
                writeQueuedReplies(q);
            };

            if (!quickOnlineCheck()) { queueIt(); return; }

            try {
                const { data, error } = await supabase
                    .from("message_replies")
                    .insert([{
                        message_id: messageId,
                        user_id: userId,
                        reply_text: trimmed,
                        is_anonymous: isAnonymous,
                    }])
                    .select("id,created_at")
                    .single();
                if (error) throw error;
                if (data) {
                    setRepliesByMessage((prev) => {
                        const cur = prev[messageId] ?? [];
                        const next = cur.map((r) =>
                            r.id === localId
                                ? { ...r, id: data.id, created_at: data.created_at, pending: false }
                                : r
                        );
                        writeCachedReplies(messageId, next.filter((r) => !r.pending));
                        return { ...prev, [messageId]: next };
                    });
                }
            } catch {
                queueIt();
            }
        },
        [userId]
    );

    const likeReply = useCallback(async (messageId: string, replyId: string) => {
        if (replyId.startsWith("local-r-")) return;

        setRepliesByMessage((prev) => {
            const cur = prev[messageId] ?? [];
            const next = cur.map((r) =>
                r.id === replyId ? { ...r, likes_count: (r.likes_count || 0) + 1 } : r
            );
            writeCachedReplies(messageId, next.filter((r) => !r.pending));
            return { ...prev, [messageId]: next };
        });

        if (!quickOnlineCheck()) {
            const q = readQueuedLikes();
            q.push({ type: "reply", messageId: replyId, queuedAt: Date.now() });
            writeQueuedLikes(q);
            return;
        }
        try {
            const { error } = await supabase.rpc("reply_increment_likes", { reply_id: replyId });
            if (error) throw error;
        } catch {
            const q = readQueuedLikes();
            q.push({ type: "reply", messageId: replyId, queuedAt: Date.now() });
            writeQueuedLikes(q);
        }
    }, []);

    // Flush queued replies on reconnect (called from orchestrator)
    const flushReplies = useCallback(async () => {
        if (!userId || !quickOnlineCheck()) return;
        const queue = readQueuedReplies();
        if (queue.length === 0) return;

        const remaining: QueuedReply[] = [];
        for (const item of queue) {
            try {
                const { data, error } = await supabase
                    .from("message_replies")
                    .insert([{
                        message_id: item.message_id,
                        user_id: item.user_id,
                        reply_text: item.reply_text,
                        is_anonymous: item.is_anonymous,
                    }])
                    .select("id,created_at")
                    .single();
                if (error) throw error;
                if (data) {
                    setRepliesByMessage((prev) => {
                        const cur = prev[item.message_id] ?? [];
                        const next = cur.map((r) =>
                            r.id === item.localId
                                ? { ...r, id: data.id, created_at: data.created_at, pending: false }
                                : r
                        );
                        writeCachedReplies(item.message_id, next.filter((r) => !r.pending));
                        return { ...prev, [item.message_id]: next };
                    });
                }
            } catch {
                remaining.push(item);
            }
        }
        writeQueuedReplies(remaining);
        // Keep pending count fresh for the modal
        const total = readQueuedPosts().length + readQueuedLikes().length + remaining.length;
        return total;
    }, [userId]);

    return {
        repliesByMessage,
        loadingFor,
        loadReplies,
        postReply,
        likeReply,
        flushReplies,
    };
}