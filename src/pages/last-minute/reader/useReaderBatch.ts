// src/pages/last-minute/reader/useReaderBatch.ts
//
// Batch loading + answer submission.
// - Batch fetch is cache-first (per paper + offset).
// - Reveals are cached per question + selected answer.
// - submit() runs the optimistic flow + DB write, then caches.
// - Batch change only fetches if the batch isn't cached.

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import type { Q, Reveal } from "./readerTypes";
import { BATCH } from "./readerTypes";
import {
    readBatchCache, writeBatchCache, isBatchFresh,
    readRevealCache, writeRevealCache,
} from "./readerCache";

interface Args {
    paperId: string | null;
    idx: number;
    batchStart: number;
    answers: Record<string, string>;
    reveals: Record<string, Reveal>;
    setBatch: (q: Q[]) => void;
    setBatchStart: (n: number) => void;
    setReveals: (fn: (prev: Record<string, Reveal>) => Record<string, Reveal>) => void;
}

export function useReaderBatch({
    paperId, idx, batchStart, answers, reveals,
    setBatch, setBatchStart, setReveals,
}: Args) {
    const [loadingBatch, setLoadingBatch] = useState(false);
    const isMounted = useRef(true);
    useEffect(() => {
        isMounted.current = true;
        return () => { isMounted.current = false; };
    }, []);

    // Batch change effect — mirrors the original.
    useEffect(() => {
        if (!paperId) return;
        const start = Math.floor(idx / BATCH) * BATCH;
        if (start === batchStart) {
            setLoadingBatch(false);
            return;
        }

        let live = true;
        setLoadingBatch(true);
        (async () => {
            try {
                let freshRows: Q[] = [];
                const cached = readBatchCache<Q>(paperId, start, BATCH);
                if (cached && isBatchFresh(paperId, start, BATCH)) {
                    freshRows = cached.data;
                } else {
                    const { data, error } = await supabase.rpc("lm_get_batch", {
                        p_paper_id: paperId, p_offset: start, p_limit: BATCH,
                    });
                    if (!live) return;
                    if (!error) {
                        freshRows = (data ?? []) as Q[];
                        writeBatchCache(paperId, start, BATCH, freshRows);
                    }
                }
                if (!live) return;

                setBatch(freshRows);
                setBatchStart(start);

                // Reveals for already-answered questions in this batch — cache-first.
                const batchIds = freshRows.map((q) => q.id);
                const answeredInBatch = batchIds.filter((id) => answers[id]);
                const missing: string[] = [];
                const cachedReveals: Record<string, Reveal> = {};
                for (const qid of answeredInBatch) {
                    if (reveals[qid]) {
                        cachedReveals[qid] = reveals[qid];
                        continue;
                    }
                    const cachedReveal = readRevealCache(qid, answers[qid]);
                    if (cachedReveal) {
                        cachedReveals[qid] = cachedReveal.data;
                    } else {
                        missing.push(qid);
                    }
                }
                if (Object.keys(cachedReveals).length > 0) {
                    setReveals((prev) => ({ ...prev, ...cachedReveals }));
                }

                if (missing.length > 0) {
                    const results = await Promise.all(
                        missing.map((qid) =>
                            supabase.rpc("lm_submit_answer", { p_question_id: qid, p_selected: answers[qid] })
                                .then(({ data }) => ({ qid, data }))
                        )
                    );
                    if (!live) return;
                    const newReveals: Record<string, Reveal> = {};
                    for (const { qid, data } of results) {
                        if (data?.[0]) {
                            const reveal = data[0] as Reveal;
                            newReveals[qid] = reveal;
                            writeRevealCache(qid, answers[qid], reveal);
                        }
                    }
                    if (Object.keys(newReveals).length > 0) {
                        setReveals((prev) => ({ ...prev, ...newReveals }));
                    }
                }
            } finally {
                if (live && isMounted.current) setLoadingBatch(false);
            }
        })();
        return () => { live = false; };
    }, [idx, paperId, batchStart, answers, reveals, setBatch, setBatchStart, setReveals]);

    // Submit answer — cache-first for the reveal.
    const submit = useCallback(
        async (current: Q, answers: Record<string, string>, reveals: Record<string, Reveal>,
            setAnswers: (fn: (prev: Record<string, string>) => Record<string, string>) => void,
            setRevealsLocal: (fn: (prev: Record<string, Reveal>) => Record<string, Reveal>) => void,
            setExplanationFor: (id: string | null) => void,
            setPendingReflection: (fn: (prev: Record<string, boolean>) => Record<string, boolean>) => void,
            setErr: (msg: string | null) => void,
            setSubmitting: (id: string | null) => void,
            isMuted: boolean,
            persistProgress: (a: Record<string, string>, r: Record<string, Reveal>) => Promise<void>,
            playSound: (s: string, v?: boolean) => void,
            letter: "A" | "B" | "C" | "D") => {
            if (!current || answers[current.id]) return;
            if (navigator.vibrate) navigator.vibrate(20);
            setSubmitting(current.id);
            const nextAnswers = { ...answers, [current.id]: letter };
            setAnswers(() => nextAnswers);

            let reveal: Reveal | null = null;
            const cachedReveal = readRevealCache(current.id, letter);
            if (cachedReveal) {
                reveal = cachedReveal.data;
            } else {
                const { data, error } = await supabase.rpc("lm_submit_answer", {
                    p_question_id: current.id, p_selected: letter,
                });
                if (error || !data || !data[0]) {
                    setAnswers((prev) => {
                        const c = { ...prev }; delete c[current.id]; return c;
                    });
                    setErr(error?.message || "Could not submit answer");
                    setSubmitting(null);
                    return;
                }
                reveal = data[0] as Reveal;
                writeRevealCache(current.id, letter, reveal);
            }

            const nextReveals = { ...reveals, [current.id]: reveal };
            setRevealsLocal(() => nextReveals);

            if (!isMuted) playSound(reveal.is_correct ? "tap-correct" : "tap-wrong");
            if (navigator.vibrate) navigator.vibrate(reveal.is_correct ? 50 : [100, 50, 100]);

            setExplanationFor(current.id);
            if (!reveal.is_correct) setPendingReflection((prev) => ({ ...prev, [current.id]: true }));

            persistProgress(nextAnswers, nextReveals).catch(() => { });
            setSubmitting(null);
        },
        []
    );

    return { loadingBatch, submit };
}