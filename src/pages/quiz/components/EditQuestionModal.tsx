// src/pages/quiz/components/EditQuestionModal.tsx

"use client";

import { CenteredModal } from "@/components/ui/CenteredModal";

interface Props {
    open: boolean;
    onClose: () => void;
    onOpenEditor: () => void;
}

export function EditQuestionModal({ open, onClose, onOpenEditor }: Props) {
    return (
        <CenteredModal
            open={open}
            onClose={onClose}
            title="Edit this question?"
            maxWidthClass="max-w-sm"
        >
            <div className="px-4 pt-2 pb-5 space-y-4">
                <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-snug">
                    Editing opens the Contribute page pre-filled with this question. Changes
                    will update the unit for future students. Past attempts stay as they were.
                </p>
                <div className="flex gap-2">
                    <button
                        onClick={onClose}
                        className="flex-1 h-11 rounded-xl bg-slate-100 dark:bg-white/[0.06]
                                   text-slate-700 dark:text-slate-300 text-[13px] font-bold
                                   active:scale-[0.97] transition-transform"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={onOpenEditor}
                        className="flex-1 h-11 rounded-xl bg-blue-600 text-white text-[13px] font-bold
                                   active:scale-[0.97] transition-transform"
                    >
                        Open editor
                    </button>
                </div>
            </div>
        </CenteredModal>
    );
}