// src/features/medtube/constants.ts
import { TrendingUp, Calendar, Play, Upload } from "lucide-react";
import type { CategoryTab } from "./types";

export const VIDEO_GRID_CLASS =
    "grid gap-4 md:gap-4 lg:gap-5 " +
    "grid-cols-1 " +
    "sm:grid-cols-2 " +
    "md:grid-cols-3 " +
    "lg:grid-cols-3 " +
    "xl:grid-cols-3";

export const PAGE_SIZE = 20;

export const CATEGORIES: CategoryTab[] = [
    { id: "trending", name: "Trending", icon: TrendingUp },
    { id: "recent", name: "Recent", icon: Calendar },
    { id: "emergency", name: "Emergency Medicine", icon: Play },
    { id: "pharmacology", name: "Pharmacology", icon: Play },
    { id: "clinical", name: "Clinical Skills", icon: Play },
    { id: "conditions", name: "Medical Conditions", icon: Play },
    { id: "mine", name: "My Uploads", icon: Upload },
];

export const ALL_TABS: CategoryTab[] = [
    { id: "all", name: "All Videos", icon: Play },
    ...CATEGORIES,
];

// ─── formatters (tiny pure fns — kept here to avoid a separate file) ───
export const formatViews = (views: number | string | null | undefined): string => {
    const n = typeof views === "string" ? Number(views) : views ?? 0;
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
    return n.toString();
};

export const formatDate = (dateString: string): string => {
    const date = new Date(dateString);
    const days = Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24));
    if (days < 1) return "Today";
    if (days === 1) return "1 day ago";
    if (days < 7) return `${days} days ago`;
    if (days < 30) return `${Math.ceil(days / 7)} weeks ago`;
    return `${Math.ceil(days / 30)} months ago`;
};