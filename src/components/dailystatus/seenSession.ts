// src/components/dailystatus/seenSession.ts
// The "seen" model for the daily feed.
//
// Two different notions of "seen" — deliberately kept apart:
//
//   SERVER-SEEN  — `post.viewed_by_me === true`, as returned by the
//                  server on a fresh load. This is the ONLY thing that
//                  removes a post from the "unseen" list.
//
//   SESSION-SEEN — post ids that this mount has observed via the dwell
//                  timer. Written to localStorage (fast paint) and to the
//                  server (record_daily_post_view), but it NEVER removes
//                  the post from the currently rendered list.
//
// Consequence (the requested behaviour):
//   • A post the user scrolls past stays visible until the next fresh
//     load (reopen / manual refresh), which refreshes `viewed_by_me`.
//   • On fresh load, previously-seen posts are gone from "unseen" — the
//     normal "seen" behaviour is preserved across sessions.
//
// This module is pure data — no React, no Supabase.

export const SEEN_DWELL_MS = 1200;

export function partitionBySeen<T extends { viewed_by_me?: boolean }>(
    posts: T[],
    _sessionSeen?: Set<number>
): { unseen: T[]; seen: T[] } {
    // IMPORTANT: sessionSeen is intentionally NOT used for filtering.
    // Only server truth (`viewed_by_me`) removes a post from "unseen".
    // This is the fix for "post disappears while the user is viewing it".
    const unseen: T[] = [];
    const seen: T[] = [];
    for (const p of posts) {
        if (p.viewed_by_me === true) seen.push(p);
        else unseen.push(p);
    }
    return { unseen, seen };
}