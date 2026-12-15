// src/components/dailystatus/types.ts
export type FeedFilter =
    | "all"
    | "mine"
    | "unseen"
    | "seen"
    | "liked"
    | "with_image"
    | "with_comments";

export const FILTER_META: Record<FeedFilter, { label: string; short: string }> = {
    all: { label: "Everyone else", short: "All" },
    mine: { label: "My posts", short: "Mine" },
    unseen: { label: "Unseen from others", short: "Unseen" },
    seen: { label: "Seen from others", short: "Seen" },
    liked: { label: "Liked by me", short: "Liked" },
    with_image: { label: "With image", short: "Photos" },
    with_comments: { label: "With comments", short: "Comments" },
};