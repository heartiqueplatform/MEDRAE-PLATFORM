// src/features/medtube/types.ts

export type EmbedType = "youtube" | "vimeo" | "direct" | "other";

export interface VideoSource {
    embed_type: EmbedType;
    embed_id: string | null;
    embed_url: string | null;
}

export interface Video {
    id: string;
    title: string;
    description: string | null;
    uploaded_by: string;
    category: string;
    tags: string[] | null;
    duration: string | null;
    embed_type: EmbedType;
    embed_id: string | null;
    embed_url: string | null;
    video_url: string | null;
    is_visible: boolean;
    created_at: string;

    // enriched fields (computed client-side after fetch)
    likes_count: number;
    views_count: number;
    uploader: string;
    uploader_avatar: string | null;
    liked_by_me: boolean;
    is_watched: boolean;
}

export interface CommentProfile {
    username: string | null;
    name: string | null;
    avatar_url: string | null;
}

export interface VideoComment {
    id: string;
    user_id: string;
    video_id: string;
    comment_text: string;
    comment_type: string;
    rating: number | null;
    admin_response: string | null;
    created_at: string;
    profiles?: CommentProfile | null;
}

export interface VideoCacheEntry {
    data: Video[];
    totalCount: number;
    timestamp: number;
    userId: string;
    activeTab: string;
    watchedIds: string[];
}

export type TabId =
    | "all"
    | "trending"
    | "recent"
    | "emergency"
    | "pharmacology"
    | "clinical"
    | "conditions"
    | "mine";

export interface CategoryTab {
    id: TabId;
    name: string;
    // lucide icon component — keep it loose to avoid a hard import here
    icon: React.ComponentType<{ className?: string }>;
}