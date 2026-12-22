// src/components/MicroCase/comments/CommentRow.tsx
import { memo, useEffect, useRef, useState } from "react";
import { Heart, CornerDownRight, Trash2, Check, X } from "lucide-react";
import { UserAvatar } from "@/components/ui/avatar";
import type { CommentNode } from "./types";

export interface CommentRowProps {
    node: CommentNode;
    depth: number;
    userId: string | null;
    onReply: (c: CommentNode) => void;
    onLike: (c: CommentNode) => void;
    onDelete: (c: CommentNode) => void;
    onSaveEdit: (c: CommentNode, newBody: string) => Promise<boolean>;
}

export const CommentRow = memo(function CommentRow({
    node, depth, userId, onReply, onLike, onDelete, onSaveEdit,
}: CommentRowProps) {
    const isMine = userId && node.user_id === userId;
    const maxDepth = 4;
    const indent = Math.min(depth, maxDepth) * 14;
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(node.body);
    const [saving, setSaving] = useState(false);
    const editRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        if (editing && editRef.current) {
            editRef.current.focus();
            const len = editRef.current.value.length;
            editRef.current.setSelectionRange(len, len);
        }
    }, [editing]);

    useEffect(() => {
        if (!editing) setDraft(node.body);
    }, [node.body, editing]);

    const isEdited =
        node.updated_at &&
        new Date(node.updated_at).getTime() - new Date(node.created_at).getTime() > 2000;

    const save = async () => {
        if (saving) return;
        setSaving(true);
        const ok = await onSaveEdit(node, draft);
        setSaving(false);
        if (ok) setEditing(false);
    };

    return (
        <div>
            <div className="flex gap-2 items-start" style={{ marginLeft: indent }}>
                <UserAvatar
                    src={node.author_avatar}
                    name={node.author_name}
                    size="xs"
                    className="!w-7 !h-7 shrink-0"
                />
                <div className="flex-1 min-w-0">
                    {editing ? (
                        <div className="bg-gray-100 dark:bg-[#161b22] rounded-xl px-2.5 py-1.5">
                            <div className="flex items-center gap-1.5 mb-1">
                                <p className="text-[11px] font-bold text-gray-900 dark:text-[#e6edf3] truncate">
                                    {node.author_name}
                                </p>
                                <span className="text-[9px] text-blue-600 dark:text-blue-400 font-bold">
                                    editing
                                </span>
                            </div>
                            <textarea
                                ref={editRef}
                                value={draft}
                                onChange={(e) => setDraft(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Escape") {
                                        e.preventDefault();
                                        setEditing(false);
                                        setDraft(node.body);
                                    } else if (e.key === "Enter" && !e.shiftKey) {
                                        e.preventDefault();
                                        void save();
                                    }
                                }}
                                rows={2}
                                className="w-full resize-none bg-transparent text-[13px] text-gray-900 dark:text-[#e6edf3] leading-snug max-h-40"
                                style={{ minHeight: 40 }}
                            />
                            <div className="flex items-center justify-end gap-1.5 mt-1 pt-1">
                                <button
                                    onClick={() => { setEditing(false); setDraft(node.body); }}
                                    disabled={saving}
                                    className="flex items-center gap-1 text-[11px] font-bold text-gray-500 hover:text-gray-700 dark:text-[#8b949e] dark:hover:text-[#e6edf3] px-2 py-1 rounded-md hover:bg-gray-200 dark:hover:bg-[#21262d] active:scale-95 transition-all disabled:opacity-50"
                                >
                                    <X size={11} />
                                    Cancel
                                </button>
                                <button
                                    onClick={save}
                                    disabled={saving || !draft.trim() || draft.trim() === node.body}
                                    className="flex items-center gap-1 text-[11px] font-bold text-white bg-blue-600 hover:bg-blue-700 px-2 py-1 rounded-md active:scale-95 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    <Check size={11} />
                                    {saving ? "Saving…" : "Save"}
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="bg-gray-100 dark:bg-[#161b22] rounded-xl px-2.5 py-1.5">
                            <div className="flex items-center gap-1.5 mb-0.5">
                                <p className="text-[11px] font-bold text-gray-900 dark:text-[#e6edf3] truncate">
                                    {node.author_name}
                                </p>
                                <span className="text-[9px] text-gray-500 dark:text-[#8b949e] flex-shrink-0">
                                    {new Date(node.created_at).toLocaleDateString(undefined, {
                                        month: "short",
                                        day: "numeric",
                                    })}
                                </span>
                                {isEdited && (
                                    <span className="text-[9px] text-gray-400 dark:text-[#8b949e] italic flex-shrink-0">
                                        · edited
                                    </span>
                                )}
                            </div>
                            <p className="text-[13px] text-gray-800 dark:text-[#e6edf3] break-words whitespace-pre-wrap">
                                {node.body}
                            </p>
                        </div>
                    )}

                    {!editing && (
                        <div className="flex items-center gap-3 mt-1 ml-1">
                            <button
                                onClick={() => onLike(node)}
                                className={`flex items-center gap-1 text-[10px] font-bold transition-colors ${node.has_liked
                                    ? "text-rose-500"
                                    : "text-gray-500 hover:text-rose-500 dark:text-[#8b949e] dark:hover:text-rose-400"
                                    }`}
                            >
                                <Heart size={11} fill={node.has_liked ? "currentColor" : "none"} />
                                {node.likes_count > 0 && node.likes_count}
                            </button>
                            <button
                                onClick={() => onReply(node)}
                                className="flex items-center gap-1 text-[10px] font-bold text-gray-500 hover:text-blue-600 dark:text-[#8b949e] dark:hover:text-blue-400 transition-colors"
                            >
                                <CornerDownRight size={11} />
                                Reply
                            </button>
                            {isMine && (
                                <>
                                    <button
                                        onClick={() => { setDraft(node.body); setEditing(true); }}
                                        className="flex items-center gap-1 text-[10px] font-bold text-gray-500 hover:text-blue-600 dark:text-[#8b949e] dark:hover:text-blue-400 transition-colors"
                                    >
                                        ✏️ Edit
                                    </button>
                                    <button
                                        onClick={() => onDelete(node)}
                                        className="flex items-center gap-1 text-[10px] font-bold text-gray-500 hover:text-red-600 dark:text-[#8b949e] dark:hover:text-red-400 transition-colors"
                                    >
                                        <Trash2 size={11} />
                                        Delete
                                    </button>
                                </>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {node.children.length > 0 && (
                <div className="mt-1.5 space-y-1.5">
                    {node.children.map((child) => (
                        <CommentRow
                            key={child.id}
                            node={child}
                            depth={depth + 1}
                            userId={userId}
                            onReply={onReply}
                            onLike={onLike}
                            onDelete={onDelete}
                            onSaveEdit={onSaveEdit}
                        />
                    ))}
                </div>
            )}
        </div>
    );
});