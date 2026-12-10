// src/pages/quiz/useQuestionActions.ts

import { useState, useCallback } from "react";
import { supabase } from "@/lib/supabaseClient";
import { playSound } from "@/lib/soundManager";
import type { Question } from "./types";

export function useQuestionActions(
    userId: string | undefined,
    questions: Question[],
    setQuestions: React.Dispatch<React.SetStateAction<Question[]>>,
    filteredQuestions: Question[],
    setCurrentQuestionIndex: React.Dispatch<React.SetStateAction<number>>,
    navigate: (path: string) => void,
    unit: string | null,
    isMuted: boolean
) {
    const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
    const [deletingQuestionId, setDeletingQuestionId] = useState<string | null>(null);
    const [deleting, setDeleting] = useState(false);

    const isMine = useCallback(
        (q: Question) => !!userId && q.created_by === userId,
        [userId]
    );

    const openEditModal = useCallback((q: Question) => {
        if (!isMine(q)) return;
        if (navigator.vibrate) navigator.vibrate(15);
        setEditingQuestionId(q.id);
    }, [isMine]);

    const openDeleteModal = useCallback((q: Question) => {
        if (!isMine(q)) return;
        if (navigator.vibrate) navigator.vibrate(15);
        setDeletingQuestionId(q.id);
    }, [isMine]);

    const goToEditPage = useCallback(() => {
        const id = editingQuestionId;
        if (!id) return;
        setEditingQuestionId(null);
        const q = questions.find((x) => x.id === id);
        navigate(
            `/contribute?edit=${encodeURIComponent(id)}` +
            `&quizId=${encodeURIComponent(q?.quiz_id ?? "")}` +
            `&unit=${encodeURIComponent(unit ?? "")}`
        );
    }, [editingQuestionId, questions, navigate, unit]);

    const confirmDelete = useCallback(async () => {
        const id = deletingQuestionId;
        if (!id || !userId || deleting) return;
        setDeleting(true);
        try {
            const { error } = await supabase
                .from("quiz_questions")
                .delete()
                .eq("id", id)
                .eq("created_by", userId);
            if (error) throw error;

            setQuestions((prev) => prev.filter((x) => x.id !== id));
            setCurrentQuestionIndex((prev) =>
                Math.min(prev, Math.max(0, filteredQuestions.length - 2))
            );
            setDeletingQuestionId(null);
            if (!isMuted) playSound("tap");
            if (navigator.vibrate) navigator.vibrate([20, 30, 20]);
        } catch (err: any) {
            console.error("[QuizPage] delete failed:", err);
            alert(err?.message ?? "Could not delete question");
        } finally {
            setDeleting(false);
        }
    }, [
        deletingQuestionId, userId, deleting,
        setQuestions, setCurrentQuestionIndex,
        filteredQuestions.length, isMuted,
    ]);

    return {
        isMine,
        editingQuestionId,
        setEditingQuestionId,
        deletingQuestionId,
        setDeletingQuestionId,
        deleting,
        openEditModal,
        openDeleteModal,
        goToEditPage,
        confirmDelete,
    };
}