// src/pages/quiz/components/DeleteQuestionModal.tsx

"use client";

import { CenteredModal } from "@/components/ui/CenteredModal";

interface Props {
    open: boolean;
    onClose: () => void;
    onConfirm: () => void;
    deleting: boolean;
    unitName: string | null;
}

export function DeleteQuestionModal({ open, onClose, onConfirm, deleting, unitName }: Props) {
    return (
        <CenteredModal
            open={open}
            onClose={onClose}
            title="Delete this question?"
            maxWidthClass="max-w-sm"
        >
            <div className="px-4 pt-2 pb-5 space-y-4">
                <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-snug">
                    This permanently removes the question from{" "}
                    <strong>{unitName ?? "this unit"}</strong>. Students who already answered
                    it will still have their attempt recorded.
                </p>
                <div className="flex gap-2">
                    <button
                        onClick={onClose}
                        disabled={deleting}
                        className="flex-1 h-11 rounded-xl bg-slate-100 dark:bg-white/[0.06]
                                   text-slate-700 dark:text-slate-300 text-[13px] font-bold
                                   active:scale-[0.97] transition-transform disabled:opacity-50"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={onConfirm}
                        disabled={deleting}
                        className="flex-1 h-11 rounded-xl bg-rose-600 text-white text-[13px] font-bold
                                   active:scale-[0.97] transition-transform disabled:opacity-50"
                    >
                        {deleting ? "Deleting…" : "Delete"}
                    </button>
                </div>
            </div>
        </CenteredModal>
    );
}