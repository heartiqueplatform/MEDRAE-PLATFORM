// src/pages/quiz/components/AuthorActions.tsx

"use client";

import { Pencil, Trash2 } from "lucide-react";

interface Props {
    onEdit: () => void;
    onDelete: () => void;
}

export function AuthorActions({ onEdit, onDelete }: Props) {
    return (
        <div className="mb-2 flex items-center gap-2">
            <button
                onClick={onEdit}
                className="inline-flex items-center gap-1.5 rounded-full
                           bg-blue-50 dark:bg-blue-500/10
                           px-2.5 py-1
                           hover:bg-blue-100 dark:hover:bg-blue-500/20
                           active:scale-[0.97] transition-all touch-manipulation"
            >
                <Pencil size={12} className="text-blue-600 dark:text-blue-400" />
                <span className="text-[10.5px] font-bold text-blue-700 dark:text-blue-300">
                    Edit
                </span>
            </button>
            <button
                onClick={onDelete}
                className="inline-flex items-center gap-1.5 rounded-full
                           bg-rose-50 dark:bg-rose-500/10
                           px-2.5 py-1
                           hover:bg-rose-100 dark:hover:bg-rose-500/20
                           active:scale-[0.97] transition-all touch-manipulation"
            >
                <Trash2 size={12} className="text-rose-600 dark:text-rose-400" />
                <span className="text-[10.5px] font-bold text-rose-700 dark:text-rose-300">
                    Delete
                </span>
            </button>
        </div>
    );
}