// src/components/flashcard/api.ts
import { supabase } from "@/lib/supabaseClient";
import type { FlashcardType } from "./types";

export const RPC_TIMEOUT_MS = 7000;

export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    let timer: ReturnType<typeof setTimeout>;
    const timeout = new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), ms);
    });
    return Promise.race([promise, timeout]).finally(() => {
        clearTimeout(timer);
    });
}

export function normalizeCard(row: any): FlashcardType {
    return {
        id: row.id,
        type: row.type,
        title: row.title,
        text: row.text,
        related_unit: row.related_unit,
        difficulty: row.difficulty,
        tags: row.tags,
        image_url: row.image_url,
        source: row.source,
        exam_relevance: row.exam_relevance,
        views_count: Number(row.views_count ?? 0),
        likes_count: Number(row.likes_count ?? 0),
        saves_count: Number(row.saves_count ?? 0),
        reports_count: Number(row.reports_count ?? 0),
        is_active: true,
        is_liked: !!row.is_liked,
        is_saved: !!row.is_saved,
        is_reported: !!row.is_reported,
        report_reason: row.report_reason ?? null,
    };
}

async function pickFlashcardRaw(userId: string): Promise<FlashcardType | null> {
    try {
        const { data, error } = await withTimeout(
            Promise.resolve(supabase.rpc("get_unseen_flashcard", { p_user_id: userId })),
            RPC_TIMEOUT_MS
        );
        if (!error && data && data.length > 0) return normalizeCard(data[0]);

        const { data: fallback, error: fbErr } = await withTimeout(
            Promise.resolve(supabase.rpc("get_random_flashcard")),
            RPC_TIMEOUT_MS
        );
        if (fbErr || !fallback || fallback.length === 0) return null;
        return normalizeCard(fallback[0]);
    } catch (err) {
        console.warn("[Flashcard] pick failed:", err);
        return null;
    }
}

const inflightPicks = new Map<string, Promise<FlashcardType | null>>();

export function pickFlashcard(userId: string, cardId?: string): Promise<FlashcardType | null> {
    const key = `${userId}:${cardId || "default"}`;
    const existing = inflightPicks.get(key);
    if (existing) return existing;
    const p = pickFlashcardRaw(userId).finally(() => {
        inflightPicks.delete(key);
    });
    inflightPicks.set(key, p);
    return p;
}

const viewedCardsGlobal = new Set<string>();

export function recordViewOnce(userId: string, cardId: string): void {
    const viewKey = `${userId}:${cardId}`;
    if (viewedCardsGlobal.has(viewKey)) return;
    viewedCardsGlobal.add(viewKey);
    void supabase
        .from("flashcard_views")
        .insert({ user_id: userId, card_id: cardId })
        .then(({ error }) => {
            if (error && error.code !== "23505") {
                console.warn("[Flashcard] view row failed:", error.message);
            }
        });
    void supabase.rpc("increment_flashcard_views", { card_id_param: cardId });
}