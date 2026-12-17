// src/components/chatroom/chatHooks.ts
// ─────────────────────────────────────────────────────────────
// Unit chat data hook. Cache-first, SWR, realtime per active unit.
//
// Perf notes (Phase 5):
//   • visibleUnits: memoized on [userUnits, archivedUnits, pinnedUnits] ONLY.
//     Search is NOT applied here — the panel filters a smaller grouped view.
//   • groupedUnits: letters → Unit[] precomputed once per data change.
//   • lastMessageByUnit + unreadByUnit: precomputed once per messagesMap change.
//   • openUnit marks read AFTER messages load (fixes first-open stale read).
// ─────────────────────────────────────────────────────────────
import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { supabase } from "@/lib/supabaseClient";
import { playSound } from "@/lib/soundManager";
import { haptic } from "@/lib/haptics";
import { toast } from "@/hooks/use-toast";
import { getCached, setCached, invalidateCached, fetchCached, purgeOldCacheVersions } from "./chatCache";
import { Message, Unit, CK, TTL } from "./types";

export type UnitGroup = { letter: string; units: Unit[] };

function letterOf(title: string | null | undefined): string {
    const t = (title || "").trim();
    if (!t) return "#";
    const c = t[0].toUpperCase();
    return /[A-Z]/.test(c) ? c : "#";
}

export function useChatData(currentUserId: string | undefined) {
    const [userUnits, setUserUnits] = useState<Unit[]>([]);
    const [activeScreen, setActiveScreen] = useState<"list" | "chat">("list");
    const [activeUnit, setActiveUnit] = useState<string | null>(null);
    const [messagesMap, setMessagesMap] = useState<Record<string, Message[]>>({});
    const [lastReadMap, setLastReadMap] = useState<Record<string, number>>({});
    const [archivedUnits, setArchivedUnits] = useState<Set<string>>(new Set());
    const [pinnedUnits, setPinnedUnits] = useState<Map<string, number>>(new Map());
    const [searchQuery, setSearchQuery] = useState("");
    const [unitsLoaded, setUnitsLoaded] = useState(false);
    const [visibilityTick, setVisibilityTick] = useState(0);

    const messagesLoadedRef = useRef<Set<string>>(new Set());
    const unitsLoadedRef = useRef(false);
    const messagesMapRef = useRef<Record<string, Message[]>>({});
    useEffect(() => {
        messagesMapRef.current = messagesMap;
    }, [messagesMap]);

    const vibrate = (ms = 30) => {
        try { haptic(ms); } catch { /* ignore */ }
    };

    // ── Load units ─────────────────────────────────────────────
    const loadUserUnits = useCallback(async () => {
        if (unitsLoadedRef.current) return;

        // 1. Instant read from cache — no spinner, no wait.
        const cached = getCached<Unit[]>(CK.UNITS);
        if (cached?.length) {
            setUserUnits(cached);
            unitsLoadedRef.current = true;
            setUnitsLoaded(true);
        }

        // 2. Only hit network if cache is missing OR stale.
        try {
            const units = await fetchCached<Unit[]>(
                CK.UNITS,
                async () => {
                    const { data, error } = await supabase
                        .from("quizzes")
                        .select("id, unit_code, unit, image_url")
                        .not("unit_code", "is", null)
                        .order("unit", { ascending: true });
                    if (error) throw error;
                    return (data || [])
                        .filter((u: any) => u && typeof u.unit_code === "string" && u.unit_code.trim().length > 0)
                        .map((u: any) => ({
                            id: String(u.id),
                            unit_code: u.unit_code,
                            title: u.unit || u.unit_code || "Untitled unit",
                            image_url: u.image_url || null,
                        }));
                },
                { ttl: TTL.UNITS, revalidate: true }
            );
            // Shape-equality guard — skip re-render if identical.
            if (units?.length) {
                setUserUnits((prev) => {
                    if (prev.length === units.length && prev[0]?.id === units[0]?.id
                        && prev[prev.length - 1]?.id === units[units.length - 1]?.id) {
                        return prev;
                    }
                    return units;
                });
            }
            unitsLoadedRef.current = true;
            setUnitsLoaded(true);
        } catch (err) {
            console.warn("[chat] units fetch failed:", err);
            unitsLoadedRef.current = true;
            setUnitsLoaded(true);
        }
    }, []);

    // ── Load pin/archive state ────────────────────────────────
    const loadUserUnitState = useCallback(async () => {
        if (!currentUserId) return;
        const cachedA = getCached<string[]>(CK.ARCHIVED);
        const cachedP = getCached<Record<string, number>>(CK.PINNED);
        if (cachedA) setArchivedUnits(new Set(cachedA));
        if (cachedP) setPinnedUnits(new Map(Object.entries(cachedP)));

        try {
            const rows = await fetchCached<any[]>(
                `state_${currentUserId}`,
                async () => {
                    const { data, error } = await supabase
                        .from("chat_archives")
                        .select("unit_code, archived_at, pinned_at")
                        .eq("user_id", currentUserId);
                    if (error) throw error;
                    return data || [];
                },
                { ttl: TTL.STATE, revalidate: true }
            );
            const archived: string[] = [];
            const pinned: Record<string, number> = {};
            rows.forEach((r) => {
                if (r.archived_at) archived.push(r.unit_code);
                if (r.pinned_at) pinned[r.unit_code] = new Date(r.pinned_at).getTime();
            });
            setArchivedUnits((prev) => {
                if (prev.size === archived.length && archived.every((a) => prev.has(a))) return prev;
                return new Set(archived);
            });
            setPinnedUnits((prev) => {
                const same = prev.size === Object.keys(pinned).length
                    && Object.keys(pinned).every((k) => prev.get(k) === pinned[k]);
                return same ? prev : new Map(Object.entries(pinned));
            });
            setCached(CK.ARCHIVED, archived, TTL.STATE);
            setCached(CK.PINNED, pinned, TTL.STATE);
        } catch (err) {
            console.warn("[chat] state fetch failed:", err);
        }
    }, [currentUserId]);

    // ── Load messages for a unit ──────────────────────────────
    const loadMessages = useCallback(async (unitCode: string) => {
        if (messagesLoadedRef.current.has(unitCode)) return;
        messagesLoadedRef.current.add(unitCode);

        const cached = getCached<Message[]>(`${CK.MESSAGES_PREFIX}${unitCode}`);
        if (cached?.length) {
            setMessagesMap((p) => ({ ...p, [unitCode]: cached }));
            const cachedLast = getCached<number>(`${CK.LAST_READ_PREFIX}${unitCode}`);
            if (cachedLast) setLastReadMap((p) => ({ ...p, [unitCode]: cachedLast }));
        }

        try {
            const messages = await fetchCached<Message[]>(
                `${CK.MESSAGES_PREFIX}${unitCode}`,
                async () => {
                    const { data, error } = await supabase
                        .from("unit_messages")
                        .select(`*, profiles!fk_unit_messages_user(name, avatar_url)`)
                        .eq("unit_code", unitCode)
                        .order("created_at", { ascending: true })
                        .limit(100);
                    if (error) throw error;
                    const mapped: Message[] = (data || []).map((m: any) => ({
                        id: m.id,
                        unit_code: m.unit_code,
                        user_id: m.user_id,
                        content: m.content,
                        created_at: m.created_at,
                        sender_name: m.profiles?.name || "Unknown",
                        avatar_url: m.profiles?.avatar_url || null,
                        replyToId: m.reply_to_id || null,
                        deleted: m.deleted || false,
                    }));
                    mapped.forEach((msg) => {
                        if (msg.replyToId) {
                            const r = mapped.find((x) => x.id === msg.replyToId);
                            if (r) msg.replyToContent = r.content;
                        }
                    });
                    return mapped;
                },
                { ttl: TTL.MESSAGES, revalidate: true }
            );
            if (messages) {
                setMessagesMap((p) => ({ ...p, [unitCode]: messages }));
                setCached(`${CK.MESSAGES_PREFIX}${unitCode}`, messages, TTL.MESSAGES);
            }
        } catch (err) {
            console.warn("[chat] messages fetch failed:", err);
            messagesLoadedRef.current.delete(unitCode);
        }
    }, []);

    const openUnit = useCallback((unitCode: string) => {
        setActiveUnit(unitCode);
        setActiveScreen("chat");

        // Mark read immediately from current cache so unread badge disappears
        // right away, even before fresh messages load.
        const current = messagesMapRef.current[unitCode] || [];
        if (current.length > 0) {
            const lastId = current[current.length - 1].id;
            setLastReadMap((p) => ({ ...p, [unitCode]: lastId }));
            setCached(`${CK.LAST_READ_PREFIX}${unitCode}`, lastId, TTL.MESSAGES);
        }

        // Kick the fetch — when it lands, mark read again with the latest id.
        loadMessages(unitCode).then(() => {
            const latest = messagesMapRef.current[unitCode] || [];
            if (latest.length > 0) {
                const lastId = latest[latest.length - 1].id;
                setLastReadMap((p) => (p[unitCode] === lastId ? p : { ...p, [unitCode]: lastId }));
                setCached(`${CK.LAST_READ_PREFIX}${unitCode}`, lastId, TTL.MESSAGES);
            }
        });
    }, [loadMessages]);

    const backToList = useCallback(() => {
        setActiveScreen("list");
        setActiveUnit(null);
    }, []);

    // ── Realtime — one channel per active unit ────────────────
    useEffect(() => {
        if (activeScreen !== "chat" || !activeUnit) return;
        const unitCode = activeUnit;

        const channel = supabase
            .channel(`active-messages-${unitCode}`)
            .on(
                "postgres_changes",
                { event: "INSERT", schema: "public", table: "unit_messages", filter: `unit_code=eq.${unitCode}` },
                async (payload) => {
                    const msgData = payload.new as any;
                    const current = messagesMapRef.current[unitCode] || [];
                    if (current.some((m) => m.id === msgData.id)) return;

                    const existing = current.find((m) => m.user_id === msgData.user_id);
                    let senderName = existing?.sender_name;
                    let avatarUrl = existing?.avatar_url ?? null;
                    if (!senderName) {
                        const { data: profile } = await supabase
                            .from("profiles")
                            .select("name, avatar_url")
                            .eq("user_id", msgData.user_id)
                            .maybeSingle();
                        senderName = profile?.name || "Unknown";
                        avatarUrl = profile?.avatar_url || null;
                    }

                    let replyToContent: string | undefined;
                    if (msgData.reply_to_id) {
                        const r = current.find((m) => m.id === msgData.reply_to_id);
                        replyToContent = r ? r.content : "Referenced Data";
                    }
                    const newMessage: Message = {
                        id: msgData.id,
                        unit_code: msgData.unit_code,
                        user_id: msgData.user_id,
                        content: msgData.content,
                        created_at: msgData.created_at,
                        sender_name: senderName,
                        avatar_url: avatarUrl,
                        replyToId: msgData.reply_to_id || null,
                        replyToContent,
                    };
                    setMessagesMap((prev) => {
                        const updated = { ...prev, [unitCode]: [...(prev[unitCode] || []), newMessage] };
                        setCached(`${CK.MESSAGES_PREFIX}${unitCode}`, updated[unitCode], TTL.MESSAGES);
                        return updated;
                    });
                    // Auto-advance last-read when a new message arrives in the open unit.
                    setLastReadMap((prev) => {
                        if (prev[unitCode] === newMessage.id) return prev;
                        return { ...prev, [unitCode]: newMessage.id };
                    });
                    setCached(`${CK.LAST_READ_PREFIX}${unitCode}`, newMessage.id, TTL.MESSAGES);
                    try { playSound("notification", false); } catch { }
                }
            )
            .subscribe();

        const onVis = () => {
            if (!document.hidden) setVisibilityTick((t) => t + 1);
        };
        document.addEventListener("visibilitychange", onVis);
        return () => {
            supabase.removeChannel(channel);
            document.removeEventListener("visibilitychange", onVis);
        };
    }, [activeUnit, activeScreen, visibilityTick]);

    // ── Send / edit / delete ──────────────────────────────────
    const sendMessage = useCallback(async (unitCode: string, content: string, replyToId?: number | null) => {
        if (!currentUserId || !content.trim()) return;
        const unit = userUnits.find((u) => u.unit_code === unitCode);
        if (!unit) return;
        const { error } = await supabase
            .from("unit_messages")
            .insert([{
                unit_id: unit.id,
                unit_code: unit.unit_code,
                user_id: currentUserId,
                content: content.trim(),
                reply_to_id: replyToId || null,
            }]);
        if (error) {
            toast({ title: "Message failed", description: error.message, variant: "destructive" });
            return;
        }
        vibrate(40);
    }, [currentUserId, userUnits]);

    const editMessage = useCallback(async (unitCode: string, id: number, newContent: string) => {
        const { error } = await supabase.from("unit_messages").update({ content: newContent }).eq("id", id);
        if (error) return;
        setMessagesMap((prev) => {
            const updated = { ...prev };
            if (updated[unitCode]) {
                updated[unitCode] = updated[unitCode].map((m) => m.id === id ? { ...m, content: newContent } : m);
                setCached(`${CK.MESSAGES_PREFIX}${unitCode}`, updated[unitCode], TTL.MESSAGES);
            }
            return updated;
        });
    }, []);

    const deleteMessage = useCallback(async (unitCode: string, id: number) => {
        const { error } = await supabase
            .from("unit_messages")
            .update({ content: "This message was deleted", deleted: true })
            .eq("id", id);
        if (error) return;
        setMessagesMap((prev) => {
            const updated = { ...prev };
            if (updated[unitCode]) {
                updated[unitCode] = updated[unitCode].map((m) => m.id === id
                    ? { ...m, content: "This message was deleted", deleted: true }
                    : m);
                setCached(`${CK.MESSAGES_PREFIX}${unitCode}`, updated[unitCode], TTL.MESSAGES);
            }
            return updated;
        });
    }, []);

    // ── Pin / Unpin / Archive / Unarchive ────────────────────
    const pinUnit = useCallback(async (unitCode: string) => {
        if (!currentUserId) return;
        const now = Date.now();
        setPinnedUnits((prev) => {
            const n = new Map(prev); n.set(unitCode, now);
            setCached(CK.PINNED, Object.fromEntries(n), TTL.STATE);
            return n;
        });
        vibrate();
        try {
            const { error } = await supabase.from("chat_archives").upsert(
                { user_id: currentUserId, unit_code: unitCode, pinned_at: new Date(now).toISOString(), archived_at: null },
                { onConflict: "user_id,unit_code" }
            );
            if (error) throw error;
            invalidateCached(`state_${currentUserId}`);
        } catch (err) {
            console.error("[chat] pin failed:", err);
            setPinnedUnits((prev) => {
                const n = new Map(prev); n.delete(unitCode);
                setCached(CK.PINNED, Object.fromEntries(n), TTL.STATE);
                return n;
            });
        }
    }, [currentUserId]);

    const unpinUnit = useCallback(async (unitCode: string) => {
        if (!currentUserId) return;
        setPinnedUnits((prev) => {
            const n = new Map(prev); n.delete(unitCode);
            setCached(CK.PINNED, Object.fromEntries(n), TTL.STATE);
            return n;
        });
        vibrate();
        try {
            await supabase.from("chat_archives").update({ pinned_at: null })
                .match({ user_id: currentUserId, unit_code: unitCode });
            const { data: check } = await supabase.from("chat_archives")
                .select("archived_at").match({ user_id: currentUserId, unit_code: unitCode }).maybeSingle();
            if (check && check.archived_at == null) {
                await supabase.from("chat_archives").delete()
                    .match({ user_id: currentUserId, unit_code: unitCode });
            }
            invalidateCached(`state_${currentUserId}`);
        } catch (err) {
            console.error("[chat] unpin failed:", err);
            setPinnedUnits((prev) => {
                const n = new Map(prev); n.set(unitCode, Date.now());
                setCached(CK.PINNED, Object.fromEntries(n), TTL.STATE);
                return n;
            });
        }
    }, [currentUserId]);

    const archiveUnit = useCallback(async (unitCode: string) => {
        if (!currentUserId) return;
        const wasPinned = pinnedUnits.has(unitCode);
        setArchivedUnits((prev) => {
            const n = new Set(prev); n.add(unitCode);
            setCached(CK.ARCHIVED, Array.from(n), TTL.STATE);
            return n;
        });
        setPinnedUnits((prev) => {
            if (!prev.has(unitCode)) return prev;
            const n = new Map(prev); n.delete(unitCode);
            setCached(CK.PINNED, Object.fromEntries(n), TTL.STATE);
            return n;
        });
        vibrate();
        try {
            const { error } = await supabase.from("chat_archives").upsert(
                { user_id: currentUserId, unit_code: unitCode, archived_at: new Date().toISOString(), pinned_at: null },
                { onConflict: "user_id,unit_code" }
            );
            if (error) throw error;
            invalidateCached(`state_${currentUserId}`);
        } catch (err) {
            console.error("[chat] archive failed:", err);
            setArchivedUnits((prev) => {
                const n = new Set(prev); n.delete(unitCode);
                setCached(CK.ARCHIVED, Array.from(n), TTL.STATE);
                return n;
            });
            if (wasPinned) {
                setPinnedUnits((prev) => {
                    const n = new Map(prev); n.set(unitCode, Date.now());
                    setCached(CK.PINNED, Object.fromEntries(n), TTL.STATE);
                    return n;
                });
            }
        }
    }, [currentUserId, pinnedUnits]);

    const unarchiveUnit = useCallback(async (unitCode: string) => {
        if (!currentUserId) return;
        setArchivedUnits((prev) => {
            const n = new Set(prev); n.delete(unitCode);
            setCached(CK.ARCHIVED, Array.from(n), TTL.STATE);
            return n;
        });
        vibrate();
        try {
            await supabase.from("chat_archives").update({ archived_at: null })
                .match({ user_id: currentUserId, unit_code: unitCode });
            const { data: check } = await supabase.from("chat_archives")
                .select("pinned_at").match({ user_id: currentUserId, unit_code: unitCode }).maybeSingle();
            if (check && check.pinned_at == null) {
                await supabase.from("chat_archives").delete()
                    .match({ user_id: currentUserId, unit_code: unitCode });
            }
            invalidateCached(`state_${currentUserId}`);
        } catch (err) {
            console.error("[chat] unarchive failed:", err);
            setArchivedUnits((prev) => {
                const n = new Set(prev); n.add(unitCode);
                setCached(CK.ARCHIVED, Array.from(n), TTL.STATE);
                return n;
            });
        }
    }, [currentUserId]);

    // ── Init ──────────────────────────────────────────────────
    useEffect(() => {
        purgeOldCacheVersions();
        loadUserUnits();
    }, [loadUserUnits]);
    useEffect(() => { loadUserUnitState(); }, [loadUserUnitState]);

    // ═══════════════════════════════════════════════════════════
    // PRECOMPUTED VIEWS — computed once per data change, not per render
    // ═══════════════════════════════════════════════════════════

    // Units NOT archived. Sorted: pinned by recency, then alphabetical.
    // Search is applied by the panel — we don't touch it here.
    const visibleUnits = useMemo(() => {
        const pinned: Unit[] = [];
        const unpinned: Unit[] = [];
        for (const u of userUnits) {
            if (archivedUnits.has(u.unit_code)) continue;
            (pinnedUnits.has(u.unit_code) ? pinned : unpinned).push(u);
        }
        if (pinned.length > 1) {
            pinned.sort((a, b) =>
                (pinnedUnits.get(b.unit_code) ?? 0) - (pinnedUnits.get(a.unit_code) ?? 0)
            );
        }
        // userUnits is already alphabetical from the query — no re-sort needed.
        return pinned.length > 0 ? [...pinned, ...unpinned] : unpinned;
    }, [userUnits, archivedUnits, pinnedUnits]);

    // Alphabetical groups: letter → units. Computed once per visibleUnits change.
    const groupedUnits = useMemo<UnitGroup[]>(() => {
        const buckets = new Map<string, Unit[]>();
        for (const u of visibleUnits) {
            const letter = letterOf(u.title);
            if (!buckets.has(letter)) buckets.set(letter, []);
            buckets.get(letter)!.push(u);
        }
        const letters = Array.from(buckets.keys()).sort((a, b) => {
            if (a === "#") return 1;
            if (b === "#") return -1;
            return a.localeCompare(b);
        });
        return letters.map((letter) => ({ letter, units: buckets.get(letter)! }));
    }, [visibleUnits]);

    // Last message per unit — computed once per messagesMap change.
    const lastMessageByUnit = useMemo(() => {
        const out: Record<string, Message | undefined> = {};
        for (const u of visibleUnits) {
            const msgs = messagesMap[u.unit_code];
            out[u.unit_code] = msgs && msgs.length > 0 ? msgs[msgs.length - 1] : undefined;
        }
        return out;
    }, [visibleUnits, messagesMap]);

    // Unread count per unit — computed once per messagesMap/lastReadMap change.
    const unreadByUnit = useMemo(() => {
        const out: Record<string, number> = {};
        for (const u of visibleUnits) {
            const msgs = messagesMap[u.unit_code];
            if (!msgs || msgs.length === 0) { out[u.unit_code] = 0; continue; }
            const lastRead = lastReadMap[u.unit_code];
            if (!lastRead) { out[u.unit_code] = msgs.length; continue; }
            // Binary-ish scan from end — usually hits quickly.
            let idx = -1;
            for (let i = msgs.length - 1; i >= 0; i--) {
                if (msgs[i].id === lastRead) { idx = i; break; }
            }
            out[u.unit_code] = idx >= 0 ? msgs.length - (idx + 1) : msgs.length;
        }
        return out;
    }, [visibleUnits, messagesMap, lastReadMap]);

    const archivedList = useMemo(
        () => userUnits.filter((u) => archivedUnits.has(u.unit_code)),
        [userUnits, archivedUnits]
    );

    return {
        userUnits, messagesMap, lastReadMap, archivedUnits, pinnedUnits,
        searchQuery, setSearchQuery,
        activeScreen, activeUnit,
        // Precomputed views
        visibleUnits, archivedList,
        groupedUnits, lastMessageByUnit, unreadByUnit,
        // Actions
        openUnit, backToList,
        sendMessage, editMessage, deleteMessage,
        pinUnit, unpinUnit, archiveUnit, unarchiveUnit,
    };
}