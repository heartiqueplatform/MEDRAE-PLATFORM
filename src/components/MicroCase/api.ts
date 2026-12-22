// src/components/MicroCase/api.ts
import { supabase } from "@/lib/supabaseClient";
import type { MicroCaseCardType } from "./types";
import {
    readUserStateCache, writeUserStateCache, isUserStateFresh,
} from "./cache";

export const RPC_TIMEOUT_MS = 7000;
export const STATS_TIMEOUT_MS = 5000;

export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("timeout")), ms);
        promise.then(
            (v) => { clearTimeout(timer); resolve(v); },
            (e) => { clearTimeout(timer); reject(e); }
        );
    });
}

const inFlightUnseen = new Map<
    string,
    Promise<{ card: MicroCaseCardType | null; ok: boolean }>
>();

export async function fetchUnseenCard(
    userId: string
): Promise<{ card: MicroCaseCardType | null; ok: boolean }> {
    const existing = inFlightUnseen.get(userId);
    if (existing) return existing;

    const promise = (async () => {
        try {
            const { data, error } = await withTimeout(
                Promise.resolve(supabase.rpc("get_unseen_micro_case", { p_user_id: userId })),
                RPC_TIMEOUT_MS
            );
            if (error) {
                console.warn("[MicroCase] RPC error:", error.message);
                return { card: null, ok: false };
            }
            if (!data || data.length === 0) {
                return { card: null, ok: true };
            }
            return { card: data[0] as MicroCaseCardType, ok: true };
        } catch (err) {
            console.warn("[MicroCase] fetchUnseenCard failed:", err);
            return { card: null, ok: false };
        } finally {
            inFlightUnseen.delete(userId);
        }
    })();

    inFlightUnseen.set(userId, promise);
    return promise;
}

export async function fetchUserStateForCard(userId: string, cardId: string) {
    const cached = readUserStateCache(userId, cardId);
    if (isUserStateFresh(cached)) {
        return {
            isLiked: cached!.isLiked,
            isSaved: cached!.isSaved,
            isReported: cached!.isReported,
            reportReason: cached!.reportReason,
        };
    }

    try {
        const [liked, saved, reported] = await withTimeout(
            Promise.all([
                supabase
                    .from("micro_case_card_likes")
                    .select("card_id")
                    .eq("user_id", userId)
                    .eq("card_id", cardId)
                    .maybeSingle(),
                supabase
                    .from("micro_case_card_saved_reports")
                    .select("card_id")
                    .eq("user_id", userId)
                    .eq("card_id", cardId)
                    .maybeSingle(),
                supabase
                    .from("micro_case_card_reports")
                    .select("reason")
                    .eq("user_id", userId)
                    .eq("card_id", cardId)
                    .maybeSingle(),
            ]),
            STATS_TIMEOUT_MS
        );

        const fresh = {
            isLiked: !!liked.data,
            isSaved: !!saved.data,
            isReported: !!reported.data,
            reportReason: reported.data?.reason ?? null,
        };
        writeUserStateCache(userId, cardId, fresh);
        return fresh;
    } catch {
        if (cached) {
            return {
                isLiked: cached.isLiked,
                isSaved: cached.isSaved,
                isReported: cached.isReported,
                reportReason: cached.reportReason,
            };
        }
        return { isLiked: false, isSaved: false, isReported: false, reportReason: null };
    }
}

const viewedCardsSession = new Set<string>();

export function recordViewOnce(userId: string, cardId: string): void {
    if (viewedCardsSession.has(cardId)) return;
    viewedCardsSession.add(cardId);
    void supabase
        .from("micro_case_card_views")
        .insert({ user_id: userId, card_id: cardId })
        .then(({ error }) => {
            if (error && error.code !== "23505") {
                console.warn("[MicroCase] view insert failed:", error.message);
            }
        });
}