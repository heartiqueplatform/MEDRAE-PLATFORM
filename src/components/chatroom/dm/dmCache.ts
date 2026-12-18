// src/components/chatroom/dm/dmCache.ts
// ─────────────────────────────────────────────────────────────
// Cache key builders + timeline merge helpers.
// Reads/writes go through the shared chatCache module.
// ─────────────────────────────────────────────────────────────
import { CK, type DMMessage, type PersonalInteraction, type DMTimelineItem } from "../types";

export const dmCacheKeys = {
    threads: (userId: string) => `${CK.DM_THREADS_PREFIX}${userId}`,
    messages: (threadId: string) => `${CK.DM_MESSAGES_PREFIX}${threadId}`,
    interactions: (threadId: string) => `${CK.DM_INTERACTIONS_PREFIX}${threadId}`,
    lastRead: (threadId: string) => `${CK.LAST_READ_PREFIX}${threadId}`,
    suggestedUsers: (userId: string) => `${CK.SUGGESTED_USERS_PREFIX}${userId}`,
    templates: () => CK.TEMPLATES,
};

export function mergeTimeline(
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

export function insertSorted(list: DMTimelineItem[], item: DMTimelineItem): DMTimelineItem[] {
    const t = new Date(item.data.created_at).getTime();
    const out = [...list];
    let i = out.length;
    while (i > 0 && new Date(out[i - 1].data.created_at).getTime() > t) i--;
    out.splice(i, 0, item);
    return out;
}

/** Message tick state for the current user's sent messages. */
export type MessageTickState = "sent" | "read";