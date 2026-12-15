// src/pages/last-minute/lastMinuteTypes.ts

export type PaperCreator = {
    user_id: string | null;
    name: string | null;
    avatar_url: string | null;
    role: string | null;
    institution: string | null;
    is_verified_contributor: boolean | null;
    contributor_tier: string | null;
    nck_license_verified: boolean | null;
};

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
    purchases_count: number;
    bookmarks_count: number;
    shares_count: number;
    rating_count: number;
    rating_avg: number;
    hot_score: number;

    created_by: string | null;
    creator: PaperCreator | null;
};

export type UserState = {
    paper_id: string;
    is_entitled: boolean;
    expires_at: string | null;
    is_bookmarked: boolean;
    my_rating: number | null;
};

export const BOARDS = ["All", "NCK", "KRCHN", "KRN"] as const;
export type BoardFilter = (typeof BOARDS)[number];

export const fmt = (n: number): string => {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
    return String(n);
};