// src/components/chatroom/dmHooks.ts
import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { supabase } from "@/lib/supabaseClient";
import { playSound } from "@/lib/soundManager";
import { haptic } from "@/lib/haptics";
import { toast } from "@/hooks/use-toast";
import { getCached, setCached, fetchCached, invalidateCached } from "./chatCache";
import {
    CK, TTL,
    type DMThread, type DMMessage, type DMTimelineItem,
    type DMThreadSummary, type PersonalInteraction,
    type InteractionType, type InteractionTemplate,
} from "./types";
import { buildInteractionPayload, type InteractionMode } from "./interactionConfig";

const vibrate = (ms = 30) => { try { haptic(ms); } catch { /* ignore */ } };

function orderPair(a: string, b: string): [string, string] {
    return a < b ? [a, b] : [b, a];
}

export interface QuestionSnapshot {
    question_id: string;
    quiz_id: string;
    unit_code: string | null;
    question_text: string;
    option_a: string;
    option_b: string;
    option_c: string;
    option_d: string;
    correct_answer: "A" | "B" | "C" | "D";
    explanation: string;
    marks: number;
    topic: string | null;
    difficulty: string | null;
}

export interface ChallengeSnapshot {
    title: string;
    questions: Array<{
        id: string;
        question_text: string;
        option_a: string;
        option_b: string;
        option_c: string;
        option_d: string;
        correct_answer: "A" | "B" | "C" | "D";
        explanation: string;
    }>;
}

declare module "./types" {
    interface DMMessage {
        __pending?: boolean;
    }
}

export function useDMData(currentUserId: string | undefined) {
    const [threads, setThreads] = useState<DMThreadSummary[]>([]);
    const [threadsLoaded, setThreadsLoaded] = useState(false);
    const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
    const [timelineMap, setTimelineMap] = useState<Record<string, DMTimelineItem[]>>({});
    const [templates, setTemplates] = useState<InteractionTemplate[]>([]);
    const [suggestedUsers, setSuggestedUsers] = useState<
        Array<{ user_id: string; name: string; avatar_url: string | null }>
    >([]);
    const [unreadCountByThread, setUnreadCountByThread] = useState<Record<string, number>>({});

    const threadsLoadedRef = useRef(false);
    const messagesLoadedRef = useRef<Set<string>>(new Set());
    const timelineMapRef = useRef<Record<string, DMTimelineItem[]>>({});
    const creatingThreadRef = useRef<Map<string, Promise<DMThread>>>(new Map());
    const [visibilityTick, setVisibilityTick] = useState(0);
    const lastReadByThreadRef = useRef<Map<string, number>>(new Map());
    const threadByIdRef = useRef<Map<string, DMThreadSummary>>(new Map());

    useEffect(() => { timelineMapRef.current = timelineMap; }, [timelineMap]);
    useEffect(() => {
        const map = new Map<string, DMThreadSummary>();
        threads.forEach((t) => map.set(t.thread.id, t));
        threadByIdRef.current = map;
    }, [threads]);

    // ── Templates ─────────────────────────────────────────────
    const loadTemplates = useCallback(async () => {
        try {
            const rows = await fetchCached<InteractionTemplate[]>(
                CK.TEMPLATES,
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

    // ── Threads ───────────────────────────────────────────────
    const loadThreads = useCallback(async () => {
        if (!currentUserId) return;
        const cacheKey = `${CK.DM_THREADS_PREFIX}${currentUserId}`;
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
                        .select("scope_id, last_read_message_id")
                        .eq("user_id", currentUserId)
                        .eq("scope", "dm");
                    const lastReadMap = new Map<string, number>();
                    (rRows || []).forEach((r: any) => {
                        if (r?.scope_id && typeof r.last_read_message_id === "number") {
                            lastReadMap.set(r.scope_id, r.last_read_message_id);
                        }
                    });
                    lastReadByThreadRef.current = lastReadMap;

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
    }, [currentUserId]);

    // ── Timeline ──────────────────────────────────────────────
    const loadThreadTimeline = useCallback(async (threadId: string) => {
        if (messagesLoadedRef.current.has(threadId)) return;
        messagesLoadedRef.current.add(threadId);

        const msgKey = `${CK.DM_MESSAGES_PREFIX}${threadId}`;
        const intKey = `${CK.DM_INTERACTIONS_PREFIX}${threadId}`;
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

    const openThread = useCallback((
        threadId: string,
        seedThread?: DMThread,
        seedOtherUser?: { user_id: string; name: string; avatar_url: string | null }
    ) => {
        // Optimistically add the thread to the threads array if not already there,
        // so the DM panel can render immediately (no "Select a conversation" flash).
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
        loadThreadTimeline(threadId);
        markThreadRead(threadId);
    }, [loadThreadTimeline]);
    const closeThread = useCallback(() => setActiveThreadId(null), []);

    const markThreadRead = useCallback(async (threadId: string) => {
        if (!currentUserId) return;
        const timeline = timelineMapRef.current[threadId] || [];
        const lastText = [...timeline].reverse().find((i) => i.kind === "text") as
            | { kind: "text"; data: DMMessage } | undefined;
        if (!lastText) return;
        const lastId = lastText.data.id;
        if (lastId <= 0) return;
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
            // NEW: notify FAB badge to recompute
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("chat-reads-updated"));
            }
        } catch (err) {
            console.warn("[dm] mark read failed:", err);
        }
    }, [currentUserId]);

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
            invalidateCached(`${CK.DM_THREADS_PREFIX}${currentUserId}`);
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
        const optimisticItem: DMTimelineItem = { kind: "text", data: optimistic };

        setTimelineMap((prev) => {
            const cur = prev[threadId] || [];
            const next = insertSorted(cur, optimisticItem);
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
                `${CK.DM_MESSAGES_PREFIX}${threadId}`,
                next.filter((i) => i.kind === "text").map((i) => (i as any).data),
                TTL.DM_MESSAGES
            );
            return { ...prev, [threadId]: next };
        });

        setThreads((prev) => {
            const updated = prev.map((t) =>
                t.thread.id === threadId
                    ? {
                        ...t,
                        last_message_preview: "You: " + trimmed,
                        last_message_at: nowIso,
                        unread_count: 0,
                    }
                    : t
            );
            return [...updated].sort((a, b) =>
                new Date(b.last_message_at).getTime() -
                new Date(a.last_message_at).getTime()
            );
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
            lastReadByThreadRef.current.set(threadId, real.id);
        } catch { /* ignore */ }

        vibrate(40);
    }, [currentUserId]);
    // ── Edit a DM message ─────────────────────────────────────
    const editDMMessage = useCallback(async (
        threadId: string,
        id: number,
        newContent: string
    ) => {
        if (!currentUserId || !newContent.trim()) return;
        const trimmed = newContent.trim();
        try {
            // Fetch existing to preserve the true original on subsequent edits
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
                    `${CK.DM_MESSAGES_PREFIX}${threadId}`,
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
    // ── Send interaction — EMBEDS template title+body into payload ─
    const sendInteraction = useCallback(async (params: {
        threadId: string;
        recipientId: string;
        type: InteractionType;
        templateId: number | null;
        templatePayload: Record<string, unknown>;
        mode: InteractionMode;
        userFields?: Record<string, string>;
        note?: string;
    }) => {
        if (!currentUserId) return;
        if (params.recipientId === currentUserId) {
            console.warn("[dm] sendInteraction: recipient is self — aborting");
            return;
        }
        const built = buildInteractionPayload(
            params.type, params.templatePayload, params.mode, params.userFields, params.note
        );
        const payload: Record<string, unknown> = { ...built };
        // Embed template title + body so the RECIPIENT card shows
        // the actual text the sender picked, not just the type description.
        const tpl = params.templateId
            ? templates.find((t) => t.id === params.templateId)
            : undefined;
        if (tpl) {
            payload.title = tpl.title;
            payload.body = tpl.body;
        }
        if (typeof window !== "undefined" && (window as any).__DM_DEBUG__) {
            console.log("[dm] sendInteraction:", {
                type: params.type,
                templateId: params.templateId,
                senderId: currentUserId,
                recipientId: params.recipientId,
                payloadKeys: Object.keys(payload),
            });
        }
        const { error } = await supabase.from("personal_interactions").insert([{
            sender_id: currentUserId,
            recipient_id: params.recipientId,
            thread_id: params.threadId,
            type: params.type,
            template_id: params.templateId,
            payload,
            status: "sent",
        }]);
        if (error) {
            console.error("[dm] sendInteraction failed:", error);
            try { localStorage.setItem("dm_last_error", JSON.stringify(error)); } catch { }
            toast({ title: "Could not send", description: error.message, variant: "destructive" });
            return;
        }
        try {
            await supabase.from("dm_threads")
                .update({ last_message_at: new Date().toISOString() })
                .eq("id", params.threadId);
        } catch { /* ignore */ }
        vibrate(40);
    }, [currentUserId, templates]);

    // ── Question / Challenge ──────────────────────────────────
    const fetchRandomQuestion = useCallback(async (
        unitCode?: string
    ): Promise<QuestionSnapshot | null> => {
        try {
            const { data: rpcData, error: rpcErr } = await supabase.rpc(
                "get_random_questions",
                { limit_count: 10 }
            );
            if (rpcErr) {
                console.warn("[dm] get_random_questions RPC failed:", rpcErr);
            } else if (Array.isArray(rpcData) && rpcData.length > 0) {
                let pick = rpcData[0] as any;
                if (unitCode) {
                    const ids = rpcData.map((r: any) => r.id).filter(Boolean);
                    if (ids.length > 0) {
                        const { data: unitMatches } = await supabase
                            .from("quiz_questions")
                            .select("id, quiz:quizzes!inner(unit_code)")
                            .in("id", ids)
                            .eq("quiz.unit_code", unitCode)
                            .limit(1);
                        if (unitMatches && unitMatches.length > 0) {
                            const matchId = (unitMatches[0] as any).id;
                            const matched = rpcData.find((r: any) => r.id === matchId);
                            if (matched) pick = matched;
                        }
                    }
                }

                let quizId: string | null = pick.quiz_id ?? null;
                let resolvedUnit: string | null = pick.unit_code ?? null;
                if (!quizId) {
                    const { data: qRow } = await supabase
                        .from("quiz_questions")
                        .select("quiz_id")
                        .eq("id", pick.id)
                        .maybeSingle();
                    quizId = qRow?.quiz_id ?? null;
                }
                if (quizId && !resolvedUnit) {
                    const { data: quizRow } = await supabase
                        .from("quizzes")
                        .select("unit_code")
                        .eq("id", quizId)
                        .maybeSingle();
                    resolvedUnit = quizRow?.unit_code ?? null;
                }

                return {
                    question_id: pick.id,
                    quiz_id: quizId || "",
                    unit_code: resolvedUnit,
                    question_text: pick.question_text,
                    option_a: pick.option_a,
                    option_b: pick.option_b,
                    option_c: pick.option_c,
                    option_d: pick.option_d,
                    correct_answer: pick.correct_answer,
                    explanation: pick.explanation ?? "",
                    marks: pick.marks ?? 1,
                    topic: pick.topic ?? null,
                    difficulty: pick.difficulty ?? null,
                };
            }

            // Fallback: direct query
            let q = supabase
                .from("quiz_questions")
                .select(`
                    id, quiz_id, question_text,
                    option_a, option_b, option_c, option_d,
                    correct_answer, explanation, marks, topic, difficulty
                `, { count: "exact", head: true });
            if (unitCode) {
                q = q.eq("quiz_id", unitCode as any);
            }
            const { count, error: cntErr } = await q;
            if (cntErr) throw cntErr;
            const total = count ?? 0;
            if (total === 0) {
                if (unitCode) return fetchRandomQuestion(undefined);
                return null;
            }
            const offset = Math.floor(Math.random() * total);
            const { data, error } = await supabase
                .from("quiz_questions")
                .select(`
                    id, quiz_id, question_text,
                    option_a, option_b, option_c, option_d,
                    correct_answer, explanation, marks, topic, difficulty
                `)
                .range(offset, offset)
                .limit(1)
                .maybeSingle();
            if (error) throw error;
            if (!data) return null;
            const d: any = data;

            let resolvedUnit: string | null = null;
            if (d.quiz_id) {
                const { data: quizRow } = await supabase
                    .from("quizzes")
                    .select("unit_code")
                    .eq("id", d.quiz_id)
                    .maybeSingle();
                resolvedUnit = quizRow?.unit_code ?? null;
            }

            return {
                question_id: d.id,
                quiz_id: d.quiz_id,
                unit_code: resolvedUnit,
                question_text: d.question_text,
                option_a: d.option_a,
                option_b: d.option_b,
                option_c: d.option_c,
                option_d: d.option_d,
                correct_answer: d.correct_answer,
                explanation: d.explanation,
                marks: d.marks ?? 1,
                topic: d.topic ?? null,
                difficulty: d.difficulty ?? null,
            };
        } catch (err) {
            console.warn("[dm] fetchRandomQuestion failed:", err);
            return null;
        }
    }, []);

    const fetchRandomChallenge = useCallback(async (): Promise<ChallengeSnapshot | null> => {
        try {
            const { data, error } = await supabase.rpc("get_random_questions", {
                limit_count: 10,
            });
            if (error) throw error;
            const rows = (data || []) as Array<any>;
            if (rows.length === 0) return null;
            const questions = rows.slice(0, 10).map((r) => ({
                id: r.id,
                question_text: r.question_text,
                option_a: r.option_a,
                option_b: r.option_b,
                option_c: r.option_c,
                option_d: r.option_d,
                correct_answer: r.correct_answer,
                explanation: r.explanation ?? "",
            }));
            return { title: "Friendly challenge", questions };
        } catch (err) {
            console.warn("[dm] fetchRandomChallenge failed:", err);
            return null;
        }
    }, []);

    const sendQuestion = useCallback(async (params: {
        threadId: string;
        recipientId: string;
        snapshot: QuestionSnapshot;
        note?: string;
    }) => {
        if (!currentUserId) return;
        if (params.recipientId === currentUserId) {
            console.warn("[dm] sendQuestion: recipient is self — aborting");
            return;
        }
        if (typeof window !== "undefined" && (window as any).__DM_DEBUG__) {
            console.log("[dm] sendQuestion:", {
                threadId: params.threadId,
                recipientId: params.recipientId,
                senderId: currentUserId,
                questionId: params.snapshot.question_id,
                hasOptions: !!(params.snapshot.option_a && params.snapshot.option_b),
                hasCorrect: !!params.snapshot.correct_answer,
            });
        }
        const payload: Record<string, unknown> = { ...params.snapshot };
        if (params.note && params.note.trim()) payload.note = params.note.trim();
        const { error } = await supabase.from("personal_interactions").insert([{
            sender_id: currentUserId,
            recipient_id: params.recipientId,
            thread_id: params.threadId,
            type: "question",
            template_id: null,
            payload,
            status: "sent",
        }]);
        if (error) {
            console.error("[dm] sendQuestion failed:", error);
            try { localStorage.setItem("dm_last_error", JSON.stringify(error)); } catch { }
            toast({ title: "Could not send question", description: error.message, variant: "destructive" });
            return;
        }
        try {
            await supabase.from("dm_threads")
                .update({ last_message_at: new Date().toISOString() })
                .eq("id", params.threadId);
        } catch { /* ignore */ }
        vibrate(40);
    }, [currentUserId]);

    const sendChallenge = useCallback(async (params: {
        threadId: string;
        recipientId: string;
        snapshot: ChallengeSnapshot;
        note?: string;
    }) => {
        if (!currentUserId) return;
        if (params.recipientId === currentUserId) {
            console.warn("[dm] sendChallenge: recipient is self — aborting");
            return;
        }
        if (typeof window !== "undefined" && (window as any).__DM_DEBUG__) {
            console.log("[dm] sendChallenge:", {
                threadId: params.threadId,
                recipientId: params.recipientId,
                senderId: currentUserId,
                questionsCount: params.snapshot.questions.length,
            });
        }
        const payload: Record<string, unknown> = {
            title: params.snapshot.title,
            questions: params.snapshot.questions,
        };
        if (params.note && params.note.trim()) payload.note = params.note.trim();
        const { error } = await supabase.from("personal_interactions").insert([{
            sender_id: currentUserId,
            recipient_id: params.recipientId,
            thread_id: params.threadId,
            type: "challenge",
            template_id: null,
            payload,
            status: "sent",
        }]);
        if (error) {
            console.error("[dm] sendChallenge failed:", error);
            try { localStorage.setItem("dm_last_error", JSON.stringify(error)); } catch { }
            toast({ title: "Could not send challenge", description: error.message, variant: "destructive" });
            return;
        }
        try {
            await supabase.from("dm_threads")
                .update({ last_message_at: new Date().toISOString() })
                .eq("id", params.threadId);
        } catch { /* ignore */ }
        vibrate(40);
    }, [currentUserId]);

    const respondToInteraction = useCallback(async (
        interactionId: number,
        response: Record<string, unknown>
    ) => {
        const { error } = await supabase
            .from("personal_interactions")
            .update({
                response,
                status: "responded",
                responded_at: new Date().toISOString(),
            })
            .eq("id", interactionId);
        if (error) {
            toast({ title: "Could not respond", description: error.message, variant: "destructive" });
            return;
        }
        vibrate(30);
    }, []);

    const dismissInteraction = useCallback(async (interactionId: number) => {
        await supabase
            .from("personal_interactions")
            .update({ status: "dismissed" })
            .eq("id", interactionId);
    }, []);

    // ── Realtime ──────────────────────────────────────────────
    useEffect(() => {
        if (!currentUserId) return;
        const myThreadIds = new Set(threads.map((t) => t.thread.id));

        const msgChannel = supabase
            .channel(`dm-messages-${currentUserId}`)
            .on(
                "postgres_changes",
                { event: "INSERT", schema: "public", table: "dm_messages" },
                (payload) => {
                    const m = payload.new as any;
                    if (!m || !m.thread_id) return;
                    if (!myThreadIds.has(m.thread_id)) return;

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
                        edited_at: m.edited_at ?? null,                    // ← ADD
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
                            `${CK.DM_MESSAGES_PREFIX}${m.thread_id}`,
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

                    const isActive = activeThreadId === m.thread_id;
                    const isOwnMessage = m.sender_id === currentUserId;
                    if (isActive && !isOwnMessage) {
                        try {
                            supabase.from("chat_reads").upsert(
                                {
                                    user_id: currentUserId,
                                    scope: "dm",
                                    scope_id: m.thread_id,
                                    last_read_message_id: m.id,
                                    updated_at: new Date().toISOString(),
                                },
                                { onConflict: "user_id,scope,scope_id" }
                            );
                        } catch { /* ignore */ }
                        lastReadByThreadRef.current.set(m.thread_id, m.id);
                    } else if (!isOwnMessage) {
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

                    if (m.sender_id !== currentUserId) {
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
                    if (!myThreadIds.has(m.thread_id)) return;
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
                                },
                            };
                        });
                        setCached(
                            `${CK.DM_MESSAGES_PREFIX}${m.thread_id}`,
                            next.filter((i) => i.kind === "text").map((i) => (i as any).data),
                            TTL.DM_MESSAGES
                        );
                        return { ...prev, [m.thread_id]: next };
                    });
                }
            )
            .subscribe();

        const intChannel = supabase
            .channel(`dm-interactions-${currentUserId}`)
            .on(
                "postgres_changes",
                { event: "INSERT", schema: "public", table: "personal_interactions" },
                (payload) => {
                    const it = payload.new as PersonalInteraction;
                    if (!it || !it.thread_id) return;
                    if (!myThreadIds.has(it.thread_id)) return;

                    if (typeof window !== "undefined" && (window as any).__DM_DEBUG__) {
                        console.log("[dm] realtime int INSERT:", {
                            id: it.id,
                            type: it.type,
                            sender_id: it.sender_id,
                            recipient_id: it.recipient_id,
                            currentUserId,
                        });
                    }

                    setTimelineMap((prev) => {
                        const cur = prev[it.thread_id] || [];
                        if (cur.some((i) => i.kind === "interaction" && i.data.id === it.id)) return prev;
                        const next = insertSorted(cur, { kind: "interaction", data: it });
                        setCached(
                            `${CK.DM_INTERACTIONS_PREFIX}${it.thread_id}`,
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
                                        (it.sender_id === currentUserId ? "You: " : "") +
                                        `[${it.type}]`,
                                    last_message_at: it.created_at,
                                }
                                : t
                        );
                        return [...updated].sort((a, b) =>
                            new Date(b.last_message_at).getTime() -
                            new Date(a.last_message_at).getTime()
                        );
                    });

                    if (it.sender_id !== currentUserId && activeThreadId !== it.thread_id) {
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
                    if (!myThreadIds.has(it.thread_id)) return;
                    if (typeof window !== "undefined" && (window as any).__DM_DEBUG__) {
                        console.log("[dm] realtime int UPDATE:", {
                            id: it.id,
                            type: it.type,
                            status: it.status,
                            has_response: !!it.response,
                        });
                    }
                    setTimelineMap((prev) => {
                        const cur = prev[it.thread_id] || [];
                        const next = cur.map((i) =>
                            i.kind === "interaction" && i.data.id === it.id
                                ? { kind: "interaction", data: { ...i.data, ...it } }
                                : i
                        );
                        setCached(
                            `${CK.DM_INTERACTIONS_PREFIX}${it.thread_id}`,
                            next.filter((i) => i.kind === "interaction").map((i) => (i as any).data),
                            TTL.DM_INTERACTIONS
                        );
                        return { ...prev, [it.thread_id]: next };
                    });
                }
            )
            .subscribe();

        const onVis = () => {
            if (!document.hidden) setVisibilityTick((t) => t + 1);
        };
        document.addEventListener("visibilitychange", onVis);
        return () => {
            try { supabase.removeChannel(msgChannel); } catch { /* ignore */ }
            try { supabase.removeChannel(intChannel); } catch { /* ignore */ }
            document.removeEventListener("visibilitychange", onVis);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentUserId, threads.length, activeThreadId, visibilityTick]);

    // ── Suggested users + search ──────────────────────────────
    const loadSuggestedUsers = useCallback(async () => {
        if (!currentUserId) return;
        const cacheKey = `${CK.SUGGESTED_USERS_PREFIX}${currentUserId}`;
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

    return {
        threads, threadsLoaded,
        activeThreadId, timelineMap, templates,
        suggestedUsers,
        unreadCountByThread,
        activeTimeline: activeThreadId ? (timelineMap[activeThreadId] || []) : [],
        activeThread: activeThreadId ? threads.find((t) => t.thread.id === activeThreadId) || null : null,
        openThread, closeThread,
        ensureThread, loadThreads,
        sendDMMessage, sendInteraction,
        editDMMessage,
        sendQuestion, sendChallenge,
        fetchRandomQuestion, fetchRandomChallenge,
        respondToInteraction, dismissInteraction,
        markThreadRead,
        searchUsers,
    };
}

function mergeTimeline(
    msgs: DMMessage[],
    ints: PersonalInteraction[]
): DMTimelineItem[] {
    const items: DMTimelineItem[] = [
        ...msgs.map((m) => ({ kind: "text" as const, data: m })),
        ...ints.map((i) => ({ kind: "interaction" as const, data: i })),
    ];
    items.sort((a, b) => {
        const ta = new Date(a.data.created_at).getTime();
        const tb = new Date(b.data.created_at).getTime();
        return ta - tb;
    });
    return items;
}

function insertSorted(list: DMTimelineItem[], item: DMTimelineItem): DMTimelineItem[] {
    const t = new Date(item.data.created_at).getTime();
    const out = [...list];
    let i = out.length;
    while (i > 0 && new Date(out[i - 1].data.created_at).getTime() > t) i--;
    out.splice(i, 0, item);
    return out;
}