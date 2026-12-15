// src/pages/last-minute/reader/useReaderBootstrap.ts
//
// Bootstrap hook: fetches paper metadata, entitlement, attempt,
// question IDs, and the first batch. Cache-first with TTL gate.
// Preserves the exact bootstrappedRef guard + error paths from
// the original LastMinuteReader.

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import type { PaperMeta, EntitlementRow, AttemptData, Q, Reveal, CompletedSummary } from "./readerTypes";
import { BATCH } from "./readerTypes";
import {
    readPaperCache, writePaperCache, isPaperFresh,
    readEntitlementCache, writeEntitlementCache, isEntitlementFresh,
    readAttemptCache, writeAttemptCache, isAttemptFresh,
    readIdsCache, writeIdsCache, isIdsFresh,
    readBatchCache, writeBatchCache, isBatchFresh,
    readRevealCache, writeRevealCache,
    readResultCache, writeResultCache, isResultFresh,
} from "./readerCache";

async function checkEntitlement(userId: string, paperId: string): Promise<EntitlementRow> {
    const { data: hasAccess, error } = await supabase.rpc("lm_has_access", {
        p_user_id: userId, p_paper_id: paperId,
    });
    if (error || !hasAccess) return null;

    const { data: ent } = await supabase
        .from("lm_entitlements")
        .select("expires_at")
        .eq("user_id", userId).eq("paper_id", paperId).eq("is_active", true)
        .gt("expires_at", new Date().toISOString()).maybeSingle();
    if (ent?.expires_at) return { expires_at: ent.expires_at, is_active: true };

    const { data: sub } = await supabase
        .from("subscriptions").select("expires_at")
        .eq("user_id", userId).eq("is_active", true)
        .gt("expires_at", new Date().toISOString())
        .order("expires_at", { ascending: false }).limit(1).maybeSingle();
    if (!sub?.expires_at) return null;
    return { expires_at: sub.expires_at, is_active: true };
}

interface BootstrapState {
    paperId: string | null;
    paperTitle: string;
    total: number;
    expiresAt: string | null;
    creatorName: string | null;
    creatorAvatar: string | null;
    creatorRole: string | null;
    creatorUserId: string | null;
    orderedIds: string[];
    batch: Q[];
    batchStart: number;
    answers: Record<string, string>;
    reveals: Record<string, Reveal>;
    targetIdx: number;
    loading: boolean;
    err: string | null;
    attemptCompleted: boolean;
    completedSummary: CompletedSummary | null;
    hasCompletedResult: boolean;
}

export function useReaderBootstrap(slug: string | undefined, userId: string | undefined) {
    const [state, setState] = useState<BootstrapState>({
        paperId: null,
        paperTitle: "",
        total: 0,
        expiresAt: null,
        creatorName: null,
        creatorAvatar: null,
        creatorRole: null,
        creatorUserId: null,
        orderedIds: [],
        batch: [],
        batchStart: 0,
        answers: {},
        reveals: {},
        targetIdx: 0,
        loading: true,
        err: null,
        attemptCompleted: false,
        completedSummary: null,
        hasCompletedResult: false,
    });

    const bootstrappedRef = useRef<string | null>(null);

    const bootstrap = useCallback(async () => {
        if (!slug || !userId) return;
        const bootKey = `${userId}:${slug}`;
        if (bootstrappedRef.current === bootKey) return;

        const apply = (patch: Partial<BootstrapState>) =>
            setState((prev) => ({ ...prev, ...patch }));

        apply({ loading: true, err: null });

        // ── 1) paper metadata — cache-first ──
        let paper: PaperMeta | null = null;
        const cachedPaper = readPaperCache(slug);
        if (cachedPaper && isPaperFresh(slug)) {
            paper = cachedPaper.data;
        } else {
            const { data: p } = await supabase
                .from("lm_papers")
                .select("id, title, question_count, created_by")
                .eq("slug", slug).eq("is_published", true).eq("is_deleted", false)
                .maybeSingle();
            if (!p) { apply({ err: "Paper not found.", loading: false }); bootstrappedRef.current = null; return; }

            // Creator profile (no cache — piggybacks on paper cache)
            let creatorName: string | null = null;
            let creatorAvatar: string | null = null;
            let creatorRole: string | null = null;
            if ((p as any).created_by) {
                const { data: cp } = await supabase
                    .from("profiles")
                    .select("name, avatar_url, role")
                    .eq("user_id", (p as any).created_by)
                    .maybeSingle();
                if (cp) {
                    creatorName = cp.name ?? null;
                    creatorAvatar = cp.avatar_url ?? null;
                    creatorRole = cp.role ?? null;
                }
            }

            paper = {
                id: p.id,
                title: p.title,
                question_count: p.question_count ?? 0,
                created_by: (p as any).created_by ?? null,
                creator_name: creatorName,
                creator_avatar: creatorAvatar,
                creator_role: creatorRole,
            };
            writePaperCache(slug, paper);
        }

        apply({
            paperId: paper.id,
            paperTitle: paper.title,
            total: paper.question_count,
            creatorName: paper.creator_name,
            creatorAvatar: paper.creator_avatar,
            creatorRole: paper.creator_role,
            creatorUserId: paper.created_by,
        });

        // ── 2) entitlement — cache-first ──
        let ent: EntitlementRow = null;
        const cachedEnt = readEntitlementCache(userId, paper.id);
        if (cachedEnt && isEntitlementFresh(userId, paper.id)) {
            ent = cachedEnt.data;
        } else {
            ent = await checkEntitlement(userId, paper.id);
            writeEntitlementCache(userId, paper.id, ent);
        }
        if (!ent) { apply({ err: "You don't have access to this paper yet.", loading: false }); bootstrappedRef.current = null; return; }
        apply({ expiresAt: ent.expires_at });

        // ── 3) attempt — cache-first ──
        let attempt: AttemptData = { answers_json: {}, completed_at: null };
        const cachedAttempt = readAttemptCache(userId, paper.id);
        if (cachedAttempt && isAttemptFresh(userId, paper.id)) {
            attempt = cachedAttempt.data;
        } else {
            const { data: attemptRow } = await supabase
                .from("lm_attempts")
                .select("answers_json, completed_at")
                .eq("paper_id", paper.id).eq("user_id", userId).maybeSingle();
            attempt = {
                answers_json: (attemptRow?.answers_json as Record<string, string>) ?? {},
                completed_at: attemptRow?.completed_at ?? null,
            };
            writeAttemptCache(userId, paper.id, attempt);
        }
        const savedAnswers = attempt.answers_json;
        const wasCompleted = !!attempt.completed_at;

        // ── 4) all ordered IDs — cache-first ──
        let oIds: string[] = [];
        const cachedIds = readIdsCache(paper.id);
        if (cachedIds && isIdsFresh(paper.id)) {
            oIds = cachedIds.data;
        } else {
            const { data: allIds, error: allIdsErr } = await supabase
                .rpc("lm_get_all_ids", { p_paper_id: paper.id });
            if (allIdsErr) { apply({ err: allIdsErr.message, loading: false }); bootstrappedRef.current = null; return; }
            oIds = (allIds ?? []).map((r: any) => String(r.id));
            writeIdsCache(paper.id, oIds);
        }
        apply({
            orderedIds: oIds,
            answers: savedAnswers,
            total: paper.question_count ?? oIds.length,
        });

        // ── 5) existing result — cache-first ──
        let existingResult: any = null;
        const cachedResult = readResultCache(userId, paper.id);
        if (cachedResult && isResultFresh(userId, paper.id)) {
            existingResult = cachedResult.data;
        } else {
            const { data: er } = await supabase.rpc("lm_get_my_results", { p_paper_id: paper.id });
            existingResult = er;
            writeResultCache(userId, paper.id, er);
        }
        apply({ hasCompletedResult: !!existingResult });

        // ── 6) retake screen if completed ──
        if (wasCompleted && existingResult) {
            const r = existingResult;
            apply({
                completedSummary: {
                    correct: r.score_correct ?? 0,
                    total: r.score_total ?? 0,
                    pct: r.score_pct ?? 0,
                },
                attemptCompleted: true,
                loading: false,
            });
            bootstrappedRef.current = bootKey;
            return;
        }

        // ── 7) first batch (resume point) — cache-first ──
        const firstUnanswered = oIds.findIndex((qid) => !savedAnswers[qid]);
        const targetIdx = firstUnanswered === -1 ? 0 : firstUnanswered;
        const start = Math.floor(targetIdx / BATCH) * BATCH;

        let rows: Q[] = [];
        const cachedBatch = readBatchCache<Q>(paper.id, start, BATCH);
        if (cachedBatch && isBatchFresh(paper.id, start, BATCH)) {
            rows = cachedBatch.data;
        } else {
            const { data: batchRows, error } = await supabase.rpc("lm_get_batch", {
                p_paper_id: paper.id, p_offset: start, p_limit: BATCH,
            });
            if (error) { apply({ err: error.message, loading: false }); bootstrappedRef.current = null; return; }
            rows = (batchRows ?? []) as Q[];
            writeBatchCache(paper.id, start, BATCH, rows);
        }

        // ── 8) reveals for already-answered questions in this batch — cache-first ──
        const batchIds = rows.map((r) => String(r.id));
        const answeredInBatch = batchIds.filter((id) => savedAnswers[id]);
        const newReveals: Record<string, Reveal> = {};
        const missingReveals: string[] = [];

        for (const qid of answeredInBatch) {
            const cachedReveal = readRevealCache(qid, savedAnswers[qid]);
            if (cachedReveal) {
                newReveals[qid] = cachedReveal.data;
            } else {
                missingReveals.push(qid);
            }
        }

        if (missingReveals.length > 0) {
            const results = await Promise.all(
                missingReveals.map((qid) =>
                    supabase.rpc("lm_submit_answer", { p_question_id: qid, p_selected: savedAnswers[qid] })
                        .then(({ data }) => ({ qid, data }))
                )
            );
            for (const { qid, data } of results) {
                if (data?.[0]) {
                    const reveal = data[0] as Reveal;
                    newReveals[qid] = reveal;
                    writeRevealCache(qid, savedAnswers[qid], reveal);
                }
            }
        }

        apply({
            batch: rows,
            batchStart: start,
            reveals: newReveals,
            targetIdx,
            loading: false,
        });
        bootstrappedRef.current = bootKey;
    }, [slug, userId]);

    useEffect(() => {
        bootstrap();
    }, [bootstrap]);

    const setState_patch = useCallback((patch: Partial<BootstrapState>) => {
        setState((prev) => ({ ...prev, ...patch }));
    }, []);

    return { ...state, setState: setState_patch, bootstrap };
}