// src/pages/last-minute/reader/useReaderEngagement.ts
//
// Per-question engagement (likes/comments/shares counts + my like).
// Cache-first, TTL-gated. No refetch on question navigation if cached.

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import {
    readMetaCache, writeMetaCache, isMetaFresh,
    readMyLikeCache, writeMyLikeCache, isMyLikeFresh,
} from "./readerCache";

export function useReaderEngagement(currentQuestionId: string | undefined) {
    const [qLikes, setQLikes] = useState<Record<string, number>>({});
    const [qComments, setQComments] = useState<Record<string, number>>({});
    const [qShares, setQShares] = useState<Record<string, number>>({});
    const [qLiked, setQLiked] = useState<Record<string, boolean>>({});

    const isMounted = useRef(true);
    useEffect(() => {
        isMounted.current = true;
        return () => { isMounted.current = false; };
    }, []);

    useEffect(() => {
        if (!currentQuestionId) return;
        const qid = currentQuestionId;
        let live = true;

        (async () => {
            // Meta — cache-first
            const cachedMeta = readMetaCache(qid);
            if (cachedMeta && isMetaFresh(qid)) {
                if (live && isMounted.current) {
                    setQLikes((p) => ({ ...p, [qid]: cachedMeta.data.likes_count }));
                    setQComments((p) => ({ ...p, [qid]: cachedMeta.data.comments_count }));
                    setQShares((p) => ({ ...p, [qid]: cachedMeta.data.shares_count }));
                }
            } else {
                const { data: meta } = await supabase
                    .from("lm_question_meta").select("likes_count, comments_count, shares_count")
                    .eq("id", qid).maybeSingle();
                if (meta) {
                    const fresh = {
                        likes_count: meta.likes_count ?? 0,
                        comments_count: meta.comments_count ?? 0,
                        shares_count: meta.shares_count ?? 0,
                    };
                    writeMetaCache(qid, fresh);
                    if (live && isMounted.current) {
                        setQLikes((p) => ({ ...p, [qid]: fresh.likes_count }));
                        setQComments((p) => ({ ...p, [qid]: fresh.comments_count }));
                        setQShares((p) => ({ ...p, [qid]: fresh.shares_count }));
                    }
                }
            }

            // My like — cache-first
            const cachedLike = readMyLikeCache(qid);
            if (cachedLike && isMyLikeFresh(qid)) {
                if (live && isMounted.current) {
                    setQLiked((p) => ({ ...p, [qid]: cachedLike.data }));
                }
            } else {
                const { data: liked } = await supabase
                    .from("lm_question_my_likes").select("question_id")
                    .eq("question_id", qid).maybeSingle();
                const hasLiked = !!liked;
                writeMyLikeCache(qid, hasLiked);
                if (live && isMounted.current) {
                    setQLiked((p) => ({ ...p, [qid]: hasLiked }));
                }
            }
        })();

        return () => { live = false; };
    }, [currentQuestionId]);

    const toggleQuestionLike = useCallback(async (qid: string) => {
        const next = !qLiked[qid];
        setQLiked((p) => ({ ...p, [qid]: next }));
        setQLikes((p) => ({ ...p, [qid]: Math.max(0, (p[qid] ?? 0) + (next ? 1 : -1)) }));
        if (navigator.vibrate) navigator.vibrate(30);
        writeMyLikeCache(qid, next);
        await supabase.rpc("lm_toggle_question_like", { p_question_id: qid });
        const { data: meta } = await supabase
            .from("lm_question_meta").select("likes_count").eq("id", qid).maybeSingle();
        if (meta) {
            setQLikes((p) => ({ ...p, [qid]: meta.likes_count ?? 0 }));
            // Update meta cache with fresh likes_count
            const existingMeta = readMetaCache(qid);
            if (existingMeta) {
                writeMetaCache(qid, {
                    ...existingMeta.data,
                    likes_count: meta.likes_count ?? 0,
                });
            }
        }
    }, [qLiked]);

    return { qLikes, qComments, qShares, qLiked, setQComments, setQShares, toggleQuestionLike };
}