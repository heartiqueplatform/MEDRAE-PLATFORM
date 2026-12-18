// src/components/chatroom/EditedOriginal.tsx
import { useState } from "react";
import { cn } from "@/lib/utils";

interface Props {
    content: string;
    originalContent: string;
    isMe: boolean;
}

export default function EditedOriginal({ content, originalContent, isMe }: Props) {
    const [open, setOpen] = useState(false);
    if (content === originalContent) return null;
    return (
        <div className="mb-1">
            <button
                onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
                className={cn(
                    "text-[9.5px] font-semibold italic underline-offset-2 hover:underline",
                    isMe
                        ? "text-white/70 hover:text-white"
                        : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
                )}
            >
                {open ? "Hide original" : "See original"}
            </button>
            {open && (
                <div className={cn(
                    "mt-1 p-2 rounded-lg text-[11px] opacity-80",
                    isMe
                        ? "bg-white/10 text-white/80"
                        : "bg-gray-50 dark:bg-[#21262d] text-gray-600 dark:text-gray-400"
                )}>
                    <p className="text-[9px] font-semibold uppercase tracking-wider opacity-70 mb-0.5">
                        Original
                    </p>
                    <p className="whitespace-pre-wrap line-through opacity-70">
                        {originalContent}
                    </p>
                </div>
            )}
        </div>
    );
}