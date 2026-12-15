// src/pages/last-minute/reader/useReaderComments.ts
//
// Per-question comments. Cache-first with TTL. Write-through on
// add/delete so reopening a question shows fresh state.

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import type { Comment } from "./readerTypes";
import { readCommentsCache, writeCommentsCache, isCommentsFresh } from "./readerCache";

export function useReaderComments(
    currentQuestionId: string | undefined,
    paperId: string | null,
    showQComments: boolean,
    userId: string | undefined
) {
    const [qCommentsList, setQCommentsList] = useState<Comment[]>([]);
    const [qCommentsLoading, setQCommentsLoading] = useState(false);
    const [qCommentBody, setQCommentBody] = useState("");
    const [qCommentSending, setQCommentSending] = useState(false);
    const [qReplyTo, setQReplyTo] = useState<Comment | null>(null);
    const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});

    const load = useCallback(async () => {
        if (!currentQuestionId) return;
        const qid = currentQuestionId;

        // Cache-first
        const cached = readCommentsCache(qid);
        if (cached && isCommentsFresh(qid)) {
            setQCommentsList(cached.data);
            return;
        }

        setQCommentsLoading(true);
        const { data, error } = await supabase
            .from("lm_question_comments_with_user").select("*")
            .eq("question_id", qid)
            .order("created_at", { ascending: false }).limit(60);
        if (!error) {
            const rows = (data ?? []) as Comment[];
            setQCommentsList(rows);
            writeCommentsCache(qid, rows);
        }
        setQCommentsLoading(false);
    }, [currentQuestionId]);

    useEffect(() => {
        if (showQComments) load();
    }, [showQComments, load]);

    const submit = useCallback(async () => {
        if (!currentQuestionId || !paperId || !qCommentBody.trim() || qCommentSending) return;
        setQCommentSending(true);
        const { error } = await supabase.rpc("lm_add_question_comment", {
            p_question_id: currentQuestionId, p_paper_id: paperId,
            p_body: qCommentBody.trim(), p_parent_id: qReplyTo?.id ?? null,
        });
        if (!error) {
            setQCommentBody("");
            setQReplyTo(null);
            setCommentCounts((p) => ({ ...p, [currentQuestionId]: (p[currentQuestionId] ?? 0) + 1 }));
            // Bust cache so a reopen sees the new comment
            writeCommentsCache(currentQuestionId, qCommentsList); // stale → will refetch on next open
            await load();
        }
        setQCommentSending(false);
    }, [currentQuestionId, paperId, qCommentBody, qCommentSending, qReplyTo, qCommentsList, load]);

    const deleteComment = useCallback(async (id: string) => {
        await supabase.rpc("lm_delete_question_comment", { p_comment_id: id });
        setQCommentsList((prev) => {
            const next = prev.filter((c) => c.id !== id && c.parent_id !== id);
            if (currentQuestionId) writeCommentsCache(currentQuestionId, next);
            return next;
        });
        if (currentQuestionId) {
            setCommentCounts((p) => ({ ...p, [currentQuestionId]: Math.max(0, (p[currentQuestionId] ?? 0) - 1) }));
        }
    }, [currentQuestionId]);

    return {
        qCommentsList,
        qCommentsLoading,
        qCommentBody,
        setQCommentBody,
        qCommentSending,
        qReplyTo,
        setQReplyTo,
        commentCounts,
        submit,
        deleteComment,
        load,
    };
}