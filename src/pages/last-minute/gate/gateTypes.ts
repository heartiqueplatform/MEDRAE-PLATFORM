// src/pages/last-minute/gate/gateTypes.ts

export type Paper = {
    id: string;
    slug: string;
    title: string;
    description: string | null;
    tagline: string | null;
    urgency_label: string | null;
    cover_image_url: string | null;
    exam_board: string | null;
    access_type: "paid" | "token" | "free" | "mixed";
    price_kes: number;
    token_cost: number;
    duration_days: number;
    question_count: number;
    opens_count: number;
    bookmarks_count: number;
    shares_count: number;
    rating_count: number;
    rating_avg: number;
    hot_score: number;
    created_by: string | null;
};

export type Access = {
    is_entitled: boolean;
    expires_at: string | null;
    has_subscription: boolean;
} | null;

export type Creator = {
    name: string | null;
    avatar: string | null;
    role: string | null;
};

export type UserProfile = {
    tokens: number;
    phone: string;
};

export const fmt = (n: number) => {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
    return String(n);
};

export const PAPER_COLS =
    "id,slug,title,description,tagline,urgency_label,cover_image_url,exam_board,access_type,price_kes,token_cost,duration_days,question_count,opens_count,bookmarks_count,shares_count,rating_count,rating_avg,hot_score,created_by";