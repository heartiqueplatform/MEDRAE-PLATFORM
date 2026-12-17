// src/components/chatroom/list/BuddyListSection.tsx
import { useMemo } from "react";
import { MessageSquare, Sparkles } from "lucide-react";
import type { DMThreadSummary } from "../types";
import type { BuddyRow } from "../useBuddies";
import BuddyRowView from "./BuddyRowView";
import { SubSectionHeader, BuddyListSkeleton, EmptyBuddies } from "./Sections";

export interface BuddyListSectionProps {
    buddies: BuddyRow[];
    suggestions: BuddyRow[];
    myInstitution: string | null;
    loadingBuddies: boolean;
    dmThreads: DMThreadSummary[];
    activeThreadId: string | null;
    layout: "stacked" | "columns";
    debouncedQuery: string;
    isSearching: boolean;
    onOpenBuddy: (b: BuddyRow) => void;
    onOpenSuggestion: (s: BuddyRow) => void;
    onLongPressBuddy?: (b: BuddyRow) => void;
    onContextMenuBuddy?: (b: BuddyRow) => void;
}

export default function BuddyListSection({
    buddies, suggestions, myInstitution, loadingBuddies,
    dmThreads, activeThreadId, layout, debouncedQuery, isSearching,
    onOpenBuddy, onOpenSuggestion,
    onLongPressBuddy, onContextMenuBuddy,
}: BuddyListSectionProps) {
    if (buddies.length === 0 && suggestions.length === 0 && loadingBuddies) {
        return <BuddyListSkeleton />;
    }

    // Fallback source if `buddies` is empty (fresh session, before useBuddies loads)
    const buddiesSource: BuddyRow[] = buddies.length > 0
        ? buddies
        : dmThreads.map((d): BuddyRow => ({
            user_id: d.other_user_id,
            name: d.other_user_name,
            avatar_url: d.other_user_avatar,
            institution: null,
            has_thread: true,
            thread_id: d.thread.id,
            last_message_preview: d.last_message_preview,
            last_message_at: d.last_message_at,
            unread_count: d.unread_count || 0,
            same_institution: false,
        }));

    // ── SORT BY RECENCY using dmThreads (the real-time source of truth) ──
    // dmThreads is kept sorted by last_message_at desc + re-ordered on every
    // new message. Buddies come from useBuddies which doesn't real-time
    // re-sort. We map each buddy's thread_id to its index in dmThreads —
    // smaller index = more recent → appears earlier in the list.
    // Threads not present in dmThreads fall back to buddy.last_message_at.
    const sortedBuddies = useMemo(() => {
        const orderIdx = new Map<string, number>();
        dmThreads.forEach((t, i) => orderIdx.set(t.thread.id, i));

        return [...buddiesSource].sort((a, b) => {
            const ai = a.thread_id ? orderIdx.get(a.thread_id) : undefined;
            const bi = b.thread_id ? orderIdx.get(b.thread_id) : undefined;
            // Both present in dmThreads → use that order (source of truth)
            if (ai !== undefined && bi !== undefined) return ai - bi;
            // One present, one not — the present one is more recent
            if (ai !== undefined) return -1;
            if (bi !== undefined) return 1;
            // Neither present → fall back to buddy's own last_message_at
            const at = a.last_message_at ? new Date(a.last_message_at).getTime() : 0;
            const bt = b.last_message_at ? new Date(b.last_message_at).getTime() : 0;
            return bt - at;
        });
    }, [buddiesSource, dmThreads]);

    const q = debouncedQuery.trim().toLowerCase();
    const filteredBuddies = q
        ? sortedBuddies.filter((b) => (b.name || "").toLowerCase().includes(q))
        : sortedBuddies;
    const filteredSuggestions = q
        ? suggestions.filter((s) => (s.name || "").toLowerCase().includes(q))
        : suggestions;

    return (
        <>
            {filteredBuddies.length > 0 && (
                <>
                    <SubSectionHeader
                        icon={<MessageSquare size={11} />}
                        label="Your buddies"
                        count={filteredBuddies.length}
                    />
                    {filteredBuddies.map((b) => (
                        <BuddyRowView
                            key={b.user_id}
                            buddy={b}
                            isActive={!!b.thread_id && b.thread_id === activeThreadId && layout === "columns"}
                            isSuggestion={false}
                            onTap={onOpenBuddy}
                            onLongPress={onLongPressBuddy}
                            onContextMenu={onContextMenuBuddy}
                        />
                    ))}
                </>
            )}

            {filteredSuggestions.length > 0 && (
                <>
                    <SubSectionHeader
                        icon={<Sparkles size={11} />}
                        label={myInstitution ? "Suggested · same institution first" : "Suggested"}
                        count={filteredSuggestions.length}
                    />
                    {filteredSuggestions.map((s) => (
                        <BuddyRowView
                            key={s.user_id}
                            buddy={s}
                            isActive={false}
                            isSuggestion={true}
                            onTap={onOpenSuggestion}
                            onLongPress={onLongPressBuddy}
                            onContextMenu={onContextMenuBuddy}
                        />
                    ))}
                </>
            )}

            {filteredBuddies.length === 0 && filteredSuggestions.length === 0 && (
                <EmptyBuddies isSearching={isSearching} query={debouncedQuery} />
            )}
        </>
    );
}