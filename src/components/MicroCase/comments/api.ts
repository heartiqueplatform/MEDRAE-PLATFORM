// src/components/MicroCase/comments/api.ts
import { supabase } from "@/lib/supabaseClient";
import type { CommentNode, CommentVariant } from "./types";
import { resolveEndpoints } from "./types";
import { getProfileCacheEntry, setProfileCacheEntry } from "./cache";

export async function getProfileCached(
    userId: string
): Promise<{ name: string; avatar_url: string | null } | null> {
    const cached = getProfileCacheEntry(userId);
    if (cached) return { name: cached.name, avatar_url: cached.avatar_url };
    try {
        const { data } = await supabase
            .from("profiles")
            .select("name, avatar_url")
            .eq("user_id", userId)
            .maybeSingle();
        if (data) {
            const name = data.name ?? "You";
            const avatar_url = data.avatar_url ?? null;
            setProfileCacheEntry(userId, name, avatar_url);
            return { name, avatar_url };
        }
    } catch {
        /* ignore */
    }
    return null;
}

export function buildTree(flat: any[], likedSet: Set<string>): CommentNode[] {
    const byId = new Map<string, CommentNode>();
    const roots: CommentNode[] = [];
    for (const c of flat) {
        byId.set(c.id, {
            ...c,
            likes_count: Number(c.likes_count ?? 0),
            children: [],
            has_liked: likedSet.has(c.id),
        });
    }
    for (const c of byId.values()) {
        if (c.parent_id && byId.has(c.parent_id)) {
            byId.get(c.parent_id)!.children.push(c);
        } else {
            roots.push(c);
        }
    }
    return roots;
}

/**
 * Fetch the flat comment list + liked ids for a card. Returns null on network
 * error. Dedupe is handled by the caller (in-flight map).
 */
export async function fetchComments(
    variant: CommentVariant,
    cardId: string
): Promise<{ tree: CommentNode[]; total: number } | null> {
    const ep = resolveEndpoints(variant);
    const idParam = variant === "ward" ? { p_case_id: cardId } : { p_card_id: cardId };
    const [{ data: rows, error: listErr }, { data: likes, error: likesErr }] =
        await Promise.all([
            supabase.rpc(ep.rpcList, idParam),
            supabase.rpc(ep.rpcLikes, idParam),
        ]);
    if (listErr) throw listErr;
    if (likesErr) throw likesErr;

    const likedSet = new Set<string>();
    (likes ?? []).forEach((l: any) => {
        if (l.comment_id) likedSet.add(l.comment_id);
        else if (l.id) likedSet.add(l.id);
    });
    const flat = rows ?? [];
    return { tree: buildTree(flat, likedSet), total: flat.length };
}