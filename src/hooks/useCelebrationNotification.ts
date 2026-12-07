// src/hooks/useCelebrationNotification.ts
"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/lib/supabaseClient";

export type CelebrationNotice = {
    id: string;
    title: string;
    message: string;
    type: string;
    link_url: string | null;
    created_at: string;
};

// ═══════════════════════════════════════════════════════════════
// Local "seen" ledger — per-device, permanent.
// Blocks re-shows even if the server write fails or is slow.
// ═══════════════════════════════════════════════════════════════
const SEEN_KEY = "medrae_seen_notices_v1";
const SEEN_MAX = 200;

// ═══════════════════════════════════════════════════════════════
// Session lock — "we already celebrated once this tab session".
// Set when the user dismisses a notice. Survives reloads within
// the same tab, clears when the tab closes. While set, the hook
// returns null for every fetch so nothing else can pop.
// ═══════════════════════════════════════════════════════════════
const SESSION_SHOWN_KEY = "medrae_celebration_shown_this_session";

function readSeen(): Set<string> {
    if (typeof window === "undefined") return new Set();
    try {
        const raw = localStorage.getItem(SEEN_KEY);
        if (!raw) return new Set();
        const arr = JSON.parse(raw);
        if (!Array.isArray(arr)) return new Set();
        return new Set(arr.filter((x) => typeof x === "string"));
    } catch {
        return new Set();
    }
}

function writeSeen(set: Set<string>) {
    if (typeof window === "undefined") return;
    try {
        const arr = Array.from(set).slice(-SEEN_MAX);
        localStorage.setItem(SEEN_KEY, JSON.stringify(arr));
    } catch {
        /* quota */
    }
}

/** Mark a notice ID as seen locally. Safe to call repeatedly. */
export function markNoticeSeenLocal(id: string) {
    if (!id) return;
    if (id.startsWith("demo-")) return; // demo IDs never persist
    const seen = readSeen();
    if (seen.has(id)) return;
    seen.add(id);
    writeSeen(seen);
}

/** Mark a batch of notice IDs as seen locally. */
export function markNoticesSeenLocal(ids: string[]) {
    if (!ids?.length) return;
    const seen = readSeen();
    let changed = false;
    for (const id of ids) {
        if (!id || id.startsWith("demo-")) continue;
        if (!seen.has(id)) {
            seen.add(id);
            changed = true;
        }
    }
    if (changed) writeSeen(seen);
}

/** Has this notice ID already been seen? */
export function isNoticeSeenLocal(id: string): boolean {
    if (!id) return false;
    return readSeen().has(id);
}

/** Has the user already been celebrated this session? */
export function hasCelebratedThisSession(): boolean {
    if (typeof window === "undefined") return false;
    try {
        return sessionStorage.getItem(SESSION_SHOWN_KEY) === "1";
    } catch {
        return false;
    }
}

/** Lock the session so no more celebration notices surface. */
export function markCelebratedThisSession() {
    if (typeof window === "undefined") return;
    try {
        sessionStorage.setItem(SESSION_SHOWN_KEY, "1");
    } catch {
        /* ignore */
    }
}

// ═══════════════════════════════════════════════════════════════

export function useCelebrationNotification() {
    const [notice, setNotice] = useState<CelebrationNotice | null>(null);
    const location = useLocation();

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            // ⭐ Session lock — once we've celebrated, do not fetch.
            if (hasCelebratedThisSession()) {
                if (!cancelled) setNotice(null);
                return;
            }

            const {
                data: { user },
            } = await supabase.auth.getUser();
            if (!user) return;

            const { data, error } = await supabase
                .from("notifications")
                .select("id, title, message, type, link_url, created_at")
                .eq("user_id", user.id)
                .eq("celebrate", true)
                .eq("is_read", false)
                .not(
                    "type",
                    "in",
                    '("referral_referrer","referral_referee","referral_nudge")'
                )
                .order("created_at", { ascending: false })
                .limit(20);

            if (error) return;
            if (cancelled) return;

            const rows = (data ?? []) as CelebrationNotice[];

            // Skip anything we've already seen locally.
            const fresh = rows.filter((r) => !isNoticeSeenLocal(r.id));

            if (fresh.length === 0) {
                setNotice(null);
                return;
            }

            // ⭐ Surface exactly ONE notice.
            const [first, ...rest] = fresh;

            // Silently swallow the rest so they never surface:
            //   – mark local (blocks re-show even if server lags)
            //   – mark server-side read (drops the badge to 1)
            if (rest.length > 0) {
                const restIds = rest.map((r) => r.id);
                markNoticesSeenLocal(restIds);
                void supabase
                    .from("notifications")
                    .update({ is_read: true })
                    .in("id", restIds)
                    .then(({ error: bulkErr }) => {
                        if (bulkErr) {
                            // eslint-disable-next-line no-console
                            console.warn(
                                "[useCelebrationNotification] bulk mark-read failed:",
                                bulkErr
                            );
                        }
                    });
            }

            setNotice(first);
        };

        load();

        const onVisibility = () => {
            if (document.visibilityState === "visible") load();
        };
        document.addEventListener("visibilitychange", onVisibility);

        return () => {
            cancelled = true;
            document.removeEventListener("visibilitychange", onVisibility);
        };
    }, [location.pathname]);

    /**
     * Dismiss the shown notice:
     *   1. Lock the session so nothing else surfaces this session.
     *   2. Local ledger (kill switch if the server write fails).
     *   3. Bulk mark-read ALL unread celebration notices on the
     *      server so the bell badge → 0 and nothing resurfaces
     *      on the next fresh app open.
     */
    const markRead = useCallback(async (id: string) => {
        if (!id) return;

        // 1 + 2 — instant, no network needed.
        markCelebratedThisSession();
        markNoticeSeenLocal(id);
        setNotice((current) => (current?.id === id ? null : current));

        // 3 — best-effort server write.
        try {
            const {
                data: { user },
            } = await supabase.auth.getUser();
            if (!user) return;

            await supabase
                .from("notifications")
                .update({ is_read: true })
                .eq("user_id", user.id)
                .eq("celebrate", true)
                .eq("is_read", false);
        } catch {
            // eslint-disable-next-line no-console
            console.warn("[useCelebrationNotification] server mark-read failed");
        }
    }, []);

    return { notice, markRead };
}