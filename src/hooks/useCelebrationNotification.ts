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
// Local "seen" ledger — the kill switch that stops re-shows
// even if the server write fails or is slow.
// ═══════════════════════════════════════════════════════════════
const SEEN_KEY = "medrae_seen_notices_v1";
const SEEN_MAX = 200;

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

/** Has this notice ID already been seen? */
export function isNoticeSeenLocal(id: string): boolean {
    if (!id) return false;
    return readSeen().has(id);
}

// ═══════════════════════════════════════════════════════════════

export function useCelebrationNotification() {
    const [notice, setNotice] = useState<CelebrationNotice | null>(null);
    const location = useLocation();

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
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
                .limit(5); // fetch a few so a locally-seen one can be skipped

            if (error) return;
            if (cancelled) return;

            const rows = (data ?? []) as CelebrationNotice[];

            // ⭐ Filter out anything already marked seen locally.
            //    This is what stops the "spam" — even if the server
            //    still returns the row as unread, we skip it.
            const fresh = rows.filter((r) => !isNoticeSeenLocal(r.id));

            setNotice(fresh.length > 0 ? fresh[0] : null);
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
     * Mark a notice as read. Writes to local ledger FIRST so the
     * notice can never resurface, then persists to the server
     * best-effort. Safe to call multiple times.
     */
    const markRead = useCallback(async (id: string) => {
        if (!id) return;

        // ⭐ Local kill switch — instant, permanent, no network needed.
        markNoticeSeenLocal(id);
        setNotice((current) => (current?.id === id ? null : current));

        // Best-effort server write. Correct method is .eq, NOT .where.
        try {
            await supabase
                .from("notifications")
                .update({ is_read: true })
                .eq("id", id);
        } catch {
            // Server failed — that's fine, the local ledger already
            // guarantees the notice won't show again on this device.
            // eslint-disable-next-line no-console
            console.warn("[useCelebrationNotification] server mark-read failed");
        }
    }, []);

    return { notice, markRead };
}