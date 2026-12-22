// src/components/MicroCase/comments/types.ts

export type CommentVariant = "micro" | "ward";

export type CommentNode = {
    id: string;
    card_id: string;
    user_id: string;
    parent_id: string | null;
    body: string;
    likes_count: number;
    created_at: string;
    updated_at?: string;
    author_name: string;
    author_avatar: string | null;
    children: CommentNode[];
    has_liked: boolean;
};

export type CommentMutationKind = "like" | "edit" | "delete";
export type CommentMutationOp = "add" | "remove";

export interface QueuedCommentMutation {
    id: string;            // `${userId}:${variant}:${commentId}:${kind}`
    userId: string;
    variant: CommentVariant;
    commentId: string;
    kind: CommentMutationKind;
    op: CommentMutationOp;
    body?: string;         // for edit
    createdAt: number;
    retries: number;
    lastError?: string;
}

export interface CommentsCacheEnvelope {
    tree: CommentNode[];
    ts: number;
}

export function resolveEndpoints(variant: CommentVariant) {
    if (variant === "ward") {
        return {
            rpcList: "get_ward_case_comments",
            rpcLikes: "get_ward_comment_states",
            table: "user_ward_case_comments",
            likesTable: "user_ward_case_comment_likes",
        };
    }
    return {
        rpcList: "get_micro_case_comments",
        rpcLikes: "get_micro_comment_likes",
        table: "micro_case_comments",
        likesTable: "micro_case_comment_likes",
    };
}