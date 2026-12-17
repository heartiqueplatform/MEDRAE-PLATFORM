// src/components/chatroom/useBuddies.ts
import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/lib/supabaseClient";
import { getCached, setCached, fetchCached } from "./chatCache";

const SUGGESTION_LIMIT = 30;
const CACHE_TTL = 2 * 60 * 1000;
const CACHE_KEY_PREFIX = "buddies_v2_";

export interface BuddyRow {
    user_id: string;
    name: string;
    avatar_url: string | null;
    institution: string | null;
    has_thread: boolean;
    thread_id?: string;
    last_message_preview?: string | null;
    last_message_at?: string | null;
    unread_count: number;
    same_institution: boolean;
}

interface BuddyData {
    buddies: BuddyRow[];
    suggestions: BuddyRow[];
    my_institution: string | null;
}

const EMPTY: BuddyData = { buddies: [], suggestions: [], my_institution: null };

function cleanInstitution(v: unknown): string | null {
    if (typeof v !== "string") return null;
    const t = v.trim();
    if (!t || t === "other") return null;
    return t;
}

export function useBuddies(currentUserId: string | undefined) {
    const [data, setData] = useState<BuddyData>(EMPTY);
    const [loading, setLoading] = useState(true);
    const [visibilityTick, setVisibilityTick] = useState(0);
    const loadedRef = useRef(false);
    const loadRef = useRef<((silent?: boolean) => Promise<void>) | null>(null);

    const cacheKey = currentUserId ? `${CACHE_KEY_PREFIX}${currentUserId}` : null;

    const load = useCallback(async (silent = false) => {
        if (!currentUserId || !cacheKey) {
            setData(EMPTY);
            setLoading(false);
            return;
        }

        const cached = getCached<BuddyData>(cacheKey);
        if (cached) {
            setData(cached);
            setLoading(false);
        }

        try {
            const fresh = await fetchCached<BuddyData>(
                cacheKey,
                async () => {
                    const { data: meRow } = await supabase
                        .from("profiles")
                        .select("institution")
                        .eq("user_id", currentUserId)
                        .maybeSingle();
                    const myInstitution = cleanInstitution((meRow as any)?.institution);

                    const { data: tRows, error: tErr } = await supabase
                        .from("dm_threads")
                        .select("id, user_a, user_b, last_message_at")
                        .or(`user_a.eq.${currentUserId},user_b.eq.${currentUserId}`)
                        .order("last_message_at", { ascending: false });
                    if (tErr) throw tErr;
                    const threads = (tRows || []) as Array<{
                        id: string; user_a: string; user_b: string; last_message_at: string;
                    }>;

                    const buddyIds = Array.from(new Set(
                        threads.map((t) => t.user_a === currentUserId ? t.user_b : t.user_a)
                    ));

                    const buddyProfileMap = new Map<string, {
                        name: string; avatar_url: string | null; institution: string | null;
                    }>();
                    if (buddyIds.length > 0) {
                        const { data: pRows } = await supabase
                            .from("profiles")
                            .select("user_id, name, avatar_url, institution")
                            .in("user_id", buddyIds);
                        (pRows || []).forEach((p: any) => {
                            buddyProfileMap.set(p.user_id, {
                                name: p.name || "Unknown",
                                avatar_url: p.avatar_url ?? null,
                                institution: cleanInstitution(p.institution),
                            });
                        });
                    }

                    // Last message per thread
                    const lastPreviewByThread = new Map<string, { content: string; created_at: string }>();
                    const threadIds = threads.map((t) => t.id);
                    if (threadIds.length > 0) {
                        const { data: mRows } = await supabase
                            .from("dm_messages")
                            .select("thread_id, content, created_at")
                            .in("thread_id", threadIds)
                            .order("created_at", { ascending: false })
                            .limit(threadIds.length * 2);
                        (mRows || []).forEach((m: any) => {
                            if (!lastPreviewByThread.has(m.thread_id)) {
                                lastPreviewByThread.set(m.thread_id, {
                                    content: m.content,
                                    created_at: m.created_at,
                                });
                            }
                        });
                    }

                    // Unread counts from chat_reads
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

                    const unreadMap = new Map<string, number>();
                    if (threadIds.length > 0) {
                        const { data: recent } = await supabase
                            .from("dm_messages")
                            .select("thread_id, id")
                            .in("thread_id", threadIds)
                            .order("created_at", { ascending: false })
                            .limit(threadIds.length * 50);
                        (recent || []).forEach((m: any) => {
                            const lastRead = lastReadMap.get(m.thread_id) ?? 0;
                            if (m.id > lastRead) {
                                unreadMap.set(m.thread_id, (unreadMap.get(m.thread_id) || 0) + 1);
                            }
                        });
                    }

                    const buddies: BuddyRow[] = threads
                        .map((t): BuddyRow | null => {
                            const other = t.user_a === currentUserId ? t.user_b : t.user_a;
                            const p = buddyProfileMap.get(other);
                            if (!p) return null;
                            const last = lastPreviewByThread.get(t.id);
                            return {
                                user_id: other,
                                name: p.name,
                                avatar_url: p.avatar_url,
                                institution: p.institution,
                                has_thread: true,
                                thread_id: t.id,
                                last_message_preview: last?.content ?? null,
                                last_message_at: last?.created_at ?? t.last_message_at,
                                unread_count: unreadMap.get(t.id) || 0,
                                same_institution:
                                    !!myInstitution && p.institution === myInstitution,
                            };
                        })
                        .filter((x): x is BuddyRow => !!x);

                    // Suggestions (same as before)
                    const excludeIds = new Set<string>([currentUserId, ...buddyIds]);
                    const { data: candRows } = await supabase
                        .from("profiles")
                        .select("user_id, name, avatar_url, institution")
                        .order("name", { ascending: true })
                        .limit(SUGGESTION_LIMIT * 4);

                    const suggestionsRaw: BuddyRow[] = [];
                    for (const p of (candRows || []) as any[]) {
                        if (!p?.user_id) continue;
                        if (excludeIds.has(p.user_id)) continue;
                        const inst = cleanInstitution(p.institution);
                        suggestionsRaw.push({
                            user_id: p.user_id,
                            name: p.name || "Unknown",
                            avatar_url: p.avatar_url ?? null,
                            institution: inst,
                            has_thread: false,
                            unread_count: 0,
                            same_institution: !!myInstitution && inst === myInstitution,
                        });
                    }
                    suggestionsRaw.sort((a, b) => {
                        if (a.same_institution !== b.same_institution)
                            return a.same_institution ? -1 : 1;
                        return a.name.localeCompare(b.name);
                    });
                    const suggestions = suggestionsRaw.slice(0, SUGGESTION_LIMIT);

                    return {
                        buddies,
                        suggestions,
                        my_institution: myInstitution,
                    };
                },
                { ttl: CACHE_TTL, revalidate: true }
            );

            if (fresh) {
                setData(fresh);
                setCached(cacheKey, fresh, CACHE_TTL);
            }
            loadedRef.current = true;
            setLoading(false);
        } catch (err) {
            console.warn("[buddies] fetch failed:", err);
            setLoading(false);
        }
    }, [currentUserId, cacheKey]);

    useEffect(() => { loadRef.current = load; }, [load]);

    useEffect(() => {
        if (!currentUserId) return;
        load(false);
    }, [currentUserId, load]);

    // Realtime: dm_messages INSERT → update buddy preview live
    useEffect(() => {
        if (!currentUserId) return;
        const channel = supabase
            .channel(`buddies-dm-messages-${currentUserId}`)
            .on(
                "postgres_changes",
                { event: "INSERT", schema: "public", table: "dm_messages" },
                (payload) => {
                    const m = payload.new as any;
                    if (!m || !m.thread_id) return;
                    // Update the buddy with this thread's preview
                    setData((prev) => {
                        let changed = false;
                        const nextBuddies = prev.buddies.map((b) => {
                            if (b.thread_id === m.thread_id) {
                                changed = true;
                                const isOwn = m.sender_id === currentUserId;
                                return {
                                    ...b,
                                    last_message_preview: m.content,
                                    last_message_at: m.created_at,
                                    unread_count: isOwn ? 0 : (b.unread_count || 0) + 1,
                                };
                            }
                            return b;
                        });
                        if (!changed) return prev;
                        // Re-sort by last_message_at desc
                        nextBuddies.sort((a, b) =>
                            new Date(b.last_message_at || 0).getTime() -
                            new Date(a.last_message_at || 0).getTime()
                        );
                        return { ...prev, buddies: nextBuddies };
                    });
                }
            )
            .on(
                "postgres_changes",
                { event: "INSERT", schema: "public", table: "dm_threads" },
                (payload) => {
                    const t = payload.new as any;
                    if (!t) return;
                    const mine = t.user_a === currentUserId || t.user_b === currentUserId;
                    if (!mine) return;
                    loadRef.current?.(true);
                }
            )
            .subscribe();

        const onVis = () => {
            if (!document.hidden) setVisibilityTick((t) => t + 1);
        };
        document.addEventListener("visibilitychange", onVis);
        return () => {
            try { supabase.removeChannel(channel); } catch { /* ignore */ }
            document.removeEventListener("visibilitychange", onVis);
        };
    }, [currentUserId, visibilityTick]);

    return {
        buddies: data.buddies,
        suggestions: data.suggestions,
        my_institution: data.my_institution,
        loading,
        refresh: () => load(true),
    };
}