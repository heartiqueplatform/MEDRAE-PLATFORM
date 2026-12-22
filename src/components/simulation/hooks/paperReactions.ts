// src/components/simulation/hooks/paperReactions.ts
import { supabase } from "@/lib/supabaseClient";

export type ReactionKind = "like" | "love" | "fire" | "clap" | "wow";

export const REACTION_KINDS: ReactionKind[] = [
    "like", "love", "fire", "clap", "wow",
];

export type PaperStats = {
    paper_id: string;
    like_count: number;
    comment_count: number;
    rating_avg: number;
    rating_count: number;
    my_reaction_kinds: ReactionKind[];
    my_rating: number | null;
};

/* ── stats (one call for the whole list) ─────────────────────────── */

export async function fetchPaperStats(
    paperIds: string[],
    userId: string | null
): Promise<Record<string, PaperStats>> {
    const map: Record<string, PaperStats> = {};
    if (paperIds.length === 0) return map;

    const { data, error } = await supabase.rpc("get_paper_stats_batch", {
        p_paper_ids: paperIds,
        p_user_id: userId,
    });
    if (error) {
        console.warn("[paperStats] rpc failed:", error.message);
        return map;
    }
    (data || []).forEach((row: any) => {
        map[row.paper_id] = {
            paper_id: row.paper_id,
            like_count: Number(row.like_count ?? 0),
            comment_count: Number(row.comment_count ?? 0),
            rating_avg: Number(row.rating_avg ?? 0),
            rating_count: Number(row.rating_count ?? 0),
            my_reaction_kinds: Array.isArray(row.my_reaction_kinds)
                ? row.my_reaction_kinds
                : [],
            my_rating: row.my_rating ?? null,
        };
    });
    return map;
}

/* ── reactions ───────────────────────────────────────────────────── */

export async function togglePaperReaction(
    paperId: string,
    kind: ReactionKind,
    userId: string,
    currentlyReacted: boolean
): Promise<boolean> {
    try {
        if (currentlyReacted) {
            const { error } = await supabase
                .from("paper_reactions")
                .delete()
                .eq("paper_id", paperId)
                .eq("user_id", userId)
                .eq("kind", kind);
            if (error) throw error;
            return true;
        }
        const { error } = await supabase
            .from("paper_reactions")
            .insert({ paper_id: paperId, user_id: userId, kind });
        if (error) throw error;
        return true;
    } catch (err) {
        console.warn("[paperReactions] toggle failed:", err);
        return false;
    }
}

/* ── ratings ─────────────────────────────────────────────────────── */

export async function setPaperRating(
    paperId: string,
    rating: number,
    userId: string
): Promise<boolean> {
    try {
        const { error } = await supabase
            .from("paper_ratings")
            .upsert(
                { paper_id: paperId, user_id: userId, rating },
                { onConflict: "paper_id,user_id" }
            );
        if (error) throw error;
        return true;
    } catch (err) {
        console.warn("[paperReactions] rating failed:", err);
        return false;
    }
}

export async function clearPaperRating(
    paperId: string,
    userId: string
): Promise<boolean> {
    try {
        const { error } = await supabase
            .from("paper_ratings")
            .delete()
            .eq("paper_id", paperId)
            .eq("user_id", userId);
        if (error) throw error;
        return true;
    } catch (err) {
        console.warn("[paperReactions] clear rating failed:", err);
        return false;
    }
}

/* ── comments ────────────────────────────────────────────────────── */

export async function fetchPaperComments(paperId: string): Promise<any[]> {
    const { data, error } = await supabase
        .from("paper_comments")
        .select(
            "id, paper_id, user_id, parent_id, content, deleted, created_at, updated_at, profiles:user_id (name, username, avatar_url)"
        )
        .eq("paper_id", paperId)
        .order("created_at", { ascending: true })
        .limit(200);
    if (error) {
        console.warn("[paperComments] fetch failed:", error.message);
        return [];
    }
    return data || [];
}

export async function postPaperComment(
    paperId: string,
    userId: string,
    content: string,
    parentId: number | null = null
): Promise<any | null> {
    const { data, error } = await supabase
        .from("paper_comments")
        .insert({
            paper_id: paperId,
            user_id: userId,
            content,
            parent_id: parentId,
        })
        .select(
            "id, paper_id, user_id, parent_id, content, deleted, created_at, updated_at, profiles:user_id (name, username, avatar_url)"
        )
        .single();
    if (error) {
        console.warn("[paperComments] post failed:", error.message);
        return null;
    }
    return data;
}

export async function softDeletePaperComment(
    commentId: number,
    userId: string
): Promise<boolean> {
    const { error } = await supabase
        .from("paper_comments")
        .update({ deleted: true, content: "This comment was deleted" })
        .eq("id", commentId)
        .eq("user_id", userId);
    return !error;
}

export async function editPaperComment(
    commentId: number,
    userId: string,
    content: string
): Promise<boolean> {
    const { error } = await supabase
        .from("paper_comments")
        .update({ content })
        .eq("id", commentId)
        .eq("user_id", userId);
    return !error;
}