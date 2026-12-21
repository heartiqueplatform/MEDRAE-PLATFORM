import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { FETCH_TIMEOUT_MS, DEFAULT_MESSAGES } from "../constants";
import {
    readCachedMessages,
    writeCachedMessages,
    readQueuedPosts,
    writeQueuedPosts,
    readQueuedLikes,
    writeQueuedLikes,
} from "../storage";
import type { StudentMessage, EmotionType, QueuedPost } from "../types";
import { quickOnlineCheck, realReachabilityCheck } from "./useOnlineStatus";

const withTimeout = <T,>(p: PromiseLike<T>, ms: number): Promise<T> =>
    new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("timeout")), ms);
        Promise.resolve(p).then(
            (v) => { clearTimeout(timer); resolve(v); },
            (e) => { clearTimeout(timer); reject(e); }
        );
    });

// Explicit column list — no select("*") egress waste.
const MESSAGE_COLS =
    "id,user_id,message,emotion_type,is_anonymous,is_pinned,likes_count,created_at,updated_at,display_name,avatar_url,role,institution,reply_count";

export function useMessages(userId: string | undefined) {
    const [messages, setMessages] = useState<StudentMessage[]>(() => {
        const cached = readCachedMessages();
        return cached && cached.length > 0 ? cached : DEFAULT_MESSAGES;
    });
    const [isLoading, setIsLoading] = useState(false);
    const [pendingCount, setPendingCount] = useState(0);
    const mounted = useRef(true);
    const flushingRef = useRef(false);
    const fetchedOnce = useRef(false);

    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);

    // Hydrate pending posts + count on mount
    useEffect(() => {
        const posts = readQueuedPosts();
        const likes = readQueuedLikes();
        setPendingCount(posts.length + likes.length);
        if (posts.length > 0) {
            setMessages((prev) => {
                const pending: StudentMessage[] = posts.map((p) => ({
                    id: p.localId,
                    user_id: p.user_id,
                    display_name: p.is_anonymous ? "Anonymous Student" : "You",
                    message: p.message,
                    emotion_type: p.emotion_type,
                    is_anonymous: p.is_anonymous,
                    likes_count: 0,
                    created_at: p.created_at,
                    avatar_url: null,
                    reply_count: 0,
                    pending: true,
                }));
                const existingIds = new Set(prev.map((m) => m.id));
                const merged = [...pending.filter((p) => !existingIds.has(p.id)), ...prev];
                return merged.slice(0, 20);
            });
        }
    }, []);

    const fetchMessages = useCallback(async () => {
        const cached = readCachedMessages();
        if (cached && cached.length > 0) {
            setMessages(cached);
            setIsLoading(false);
        } else {
            if (!quickOnlineCheck()) { setIsLoading(false); return; }
            setIsLoading(true);
        }

        const reachable = await realReachabilityCheck(1500);
        if (!reachable) { setIsLoading(false); return; }

        try {
            const primary = supabase
                .from("emotion_messages_with_replies")
                .select(MESSAGE_COLS)
                .order("is_pinned", { ascending: false })
                .order("created_at", { ascending: false })
                .limit(20);

            const { data, error } = await withTimeout(primary, FETCH_TIMEOUT_MS);

            if (!error && data && data.length > 0 && mounted.current) {
                setMessages(data as unknown as StudentMessage[]);
                writeCachedMessages(data as unknown as StudentMessage[]);
                fetchedOnce.current = true;
                return;
            }

            if (error) {
                const fallback = supabase
                    .from("student_messages")
                    .select(`id,user_id,message,emotion_type,is_anonymous,is_pinned,likes_count,created_at,updated_at,profiles:user_id (name, avatar_url)`)
                    .order("created_at", { ascending: false })
                    .limit(20);

                const { data: dd, error: de } = await withTimeout(fallback, FETCH_TIMEOUT_MS);
                if (de) throw de;

                if (dd && dd.length > 0 && mounted.current) {
                    const formatted: StudentMessage[] = dd.map((msg: any) => ({
                        id: msg.id,
                        user_id: msg.user_id,
                        display_name: msg.is_anonymous ? "Anonymous Student" : msg.profiles?.name || "Student",
                        message: msg.message,
                        emotion_type: msg.emotion_type,
                        is_anonymous: msg.is_anonymous,
                        likes_count: msg.likes_count || 0,
                        created_at: msg.created_at,
                        avatar_url: msg.profiles?.avatar_url || null,
                        reply_count: 0,
                    }));
                    setMessages(formatted);
                    writeCachedMessages(formatted);
                    fetchedOnce.current = true;
                }
            }
        } catch {
            console.warn("Message fetch skipped");
        } finally {
            if (mounted.current) setIsLoading(false);
        }
    }, []);

    const flushQueue = useCallback(async () => {
        if (flushingRef.current) return;
        if (!userId) return;
        if (!quickOnlineCheck()) return;
        const reachable = await realReachabilityCheck(1500);
        if (!reachable) return;

        flushingRef.current = true;
        try {
            // Like queue — dedupe by (type,id) so offline double-taps don't double-increment
            const likeQueue = readQueuedLikes();
            if (likeQueue.length > 0) {
                const seen = new Set<string>();
                const deduped: typeof likeQueue = [];
                for (const item of likeQueue) {
                    const key = `${item.type ?? "message"}:${item.messageId}`;
                    if (seen.has(key)) continue;
                    seen.add(key);
                    deduped.push(item);
                }
                const remaining: typeof likeQueue = [];
                for (const item of deduped) {
                    try {
                        const kind = item.type ?? "message";
                        const rpc = kind === "reply" ? "reply_increment_likes" : "emotion_increment_likes";
                        const arg = kind === "reply" ? { reply_id: item.messageId } : { message_id: item.messageId };
                        const { error } = await supabase.rpc(rpc, arg);
                        if (error) throw error;
                    } catch {
                        remaining.push(item);
                    }
                }
                writeQueuedLikes(remaining);
            }

            // Posts queue
            const postQueue = readQueuedPosts();
            if (postQueue.length > 0) {
                const remaining: QueuedPost[] = [];
                for (const item of postQueue) {
                    try {
                        const { data, error } = await supabase
                            .from("student_messages")
                            .insert([{
                                user_id: item.user_id,
                                message: item.message,
                                emotion_type: item.emotion_type,
                                is_anonymous: item.is_anonymous,
                            }])
                            .select("id,created_at")
                            .single();
                        if (error) throw error;
                        if (data) {
                            setMessages((prev) => {
                                const next = prev.map((m) =>
                                    m.id === item.localId
                                        ? { ...m, id: data.id, created_at: data.created_at, pending: false }
                                        : m
                                );
                                writeCachedMessages(next.filter((m) => !m.pending));
                                return next;
                            });
                        }
                    } catch {
                        remaining.push(item);
                    }
                }
                writeQueuedPosts(remaining);
            }

            const total = readQueuedPosts().length + readQueuedLikes().length;
            if (mounted.current) setPendingCount(total);
            if (total === 0 && fetchedOnce.current) fetchMessages();
        } finally {
            flushingRef.current = false;
        }
    }, [userId, fetchMessages]);

    const handleLike = useCallback(async (messageId: string) => {
        if (
            messageId.startsWith("local-") ||
            messageId.startsWith("default-") ||
            messageId.startsWith("note-")
        ) return;

        setMessages((prev) => {
            const next = prev.map((m) =>
                m.id === messageId ? { ...m, likes_count: (m.likes_count || 0) + 1 } : m
            );
            writeCachedMessages(next.filter((m) => !m.pending));
            return next;
        });

        if (!quickOnlineCheck()) {
            const q = readQueuedLikes();
            q.push({ type: "message", messageId, queuedAt: Date.now() });
            writeQueuedLikes(q);
            setPendingCount(readQueuedPosts().length + q.length);
            return;
        }

        try {
            const { error } = await supabase.rpc("emotion_increment_likes", { message_id: messageId });
            if (error) throw error;
        } catch {
            const q = readQueuedLikes();
            q.push({ type: "message", messageId, queuedAt: Date.now() });
            writeQueuedLikes(q);
            setPendingCount(readQueuedPosts().length + q.length);
        }
    }, []);

    const postMessage = useCallback(
        async (message: string, emotion: EmotionType, isAnonymous: boolean): Promise<void> => {
            if (!userId) return;
            const optimisticId = `local-${Date.now()}`;
            const optimistic: StudentMessage = {
                id: optimisticId,
                user_id: userId,
                display_name: isAnonymous ? "Anonymous Student" : "You",
                message,
                emotion_type: emotion,
                is_anonymous: isAnonymous,
                likes_count: 0,
                created_at: new Date().toISOString(),
                avatar_url: null,
                reply_count: 0,
                pending: true,
            };

            setMessages((prev) => {
                const next = [optimistic, ...prev].slice(0, 20);
                writeCachedMessages(next.filter((m) => !m.pending));
                return next;
            });

            const queueIt = () => {
                const q = readQueuedPosts();
                q.push({
                    localId: optimisticId,
                    user_id: userId,
                    message,
                    emotion_type: emotion,
                    is_anonymous: isAnonymous,
                    created_at: optimistic.created_at,
                });
                writeQueuedPosts(q);
                setPendingCount(q.length + readQueuedLikes().length);
            };

            if (!quickOnlineCheck()) { queueIt(); return; }

            try {
                const { data, error } = await supabase
                    .from("student_messages")
                    .insert([{
                        user_id: userId,
                        message,
                        emotion_type: emotion,
                        is_anonymous: isAnonymous,
                    }])
                    .select("id,created_at")
                    .single();
                if (error) throw error;
                if (data) {
                    setMessages((prev) => {
                        const next = prev.map((m) =>
                            m.id === optimisticId
                                ? { ...m, id: data.id, created_at: data.created_at, pending: false }
                                : m
                        );
                        writeCachedMessages(next.filter((m) => !m.pending));
                        return next;
                    });
                }
            } catch {
                queueIt();
            }
        },
        [userId]
    );

    return {
        messages,
        isLoading,
        pendingCount,
        fetchMessages,
        flushQueue,
        handleLike,
        postMessage,
    };
}