// src/components/resources/types.ts
//
// Shared types + constants for the Resources page.
// NOTE: The upload path (Cloudinary vs Supabase Storage) is UNCHANGED.
// Pending product-owner A/B decision. Do not change upload code until confirmed.

export type BlockTheme = {
    bar: string;
    iconBg: string;
    iconColor: string;
    badgeBg: string;
    badgeText: string;
    footerBg: string;
    footerBorder: string;
    cardBg: string;
    cardBorder: string;
    cardHoverBorder: string;
};

export const BLOCK_THEME: Record<string, BlockTheme> = {
    "PTS": {
        bar: "bg-blue-500",
        iconBg: "bg-blue-100 dark:bg-blue-950/40",
        iconColor: "text-blue-700 dark:text-blue-300",
        badgeBg: "bg-blue-200/80 dark:bg-blue-950/60",
        badgeText: "text-blue-800 dark:text-blue-200",
        footerBg: "bg-blue-100/60 dark:bg-blue-950/30",
        footerBorder: "border-none",
        cardBg: "bg-blue-50 dark:bg-blue-950/25",
        cardBorder: "border-blue-100 dark:border-blue-900/40",
        cardHoverBorder: "hover:border-blue-300 dark:hover:border-blue-700",
    },
    "BLOCK 1": {
        bar: "bg-emerald-500",
        iconBg: "bg-emerald-100 dark:bg-emerald-950/40",
        iconColor: "text-emerald-700 dark:text-emerald-300",
        badgeBg: "bg-emerald-200/80 dark:bg-emerald-950/60",
        badgeText: "text-emerald-800 dark:text-emerald-200",
        footerBg: "bg-emerald-100/60 dark:bg-emerald-950/30",
        footerBorder: "border-none",
        cardBg: "bg-emerald-50 dark:bg-emerald-950/25",
        cardBorder: "border-emerald-100 dark:border-emerald-900/40",
        cardHoverBorder: "hover:border-emerald-300 dark:hover:border-emerald-700",
    },
    "BLOCK 2": {
        bar: "bg-violet-500",
        iconBg: "bg-violet-100 dark:bg-violet-950/40",
        iconColor: "text-violet-700 dark:text-violet-300",
        badgeBg: "bg-violet-200/80 dark:bg-violet-950/60",
        badgeText: "text-violet-800 dark:text-violet-200",
        footerBg: "bg-violet-100/60 dark:bg-violet-950/30",
        footerBorder: "border-none",
        cardBg: "bg-violet-50 dark:bg-violet-950/25",
        cardBorder: "border-violet-100 dark:border-violet-900/40",
        cardHoverBorder: "hover:border-violet-300 dark:hover:border-violet-700",
    },
    "BLOCK 3": {
        bar: "bg-amber-500",
        iconBg: "bg-amber-100 dark:bg-amber-950/40",
        iconColor: "text-amber-700 dark:text-amber-300",
        badgeBg: "bg-amber-200/80 dark:bg-amber-950/60",
        badgeText: "text-amber-800 dark:text-amber-200",
        footerBg: "bg-amber-100/60 dark:bg-amber-950/30",
        footerBorder: "border-none",
        cardBg: "bg-amber-50 dark:bg-amber-950/25",
        cardBorder: "border-amber-100 dark:border-amber-900/40",
        cardHoverBorder: "hover:border-amber-300 dark:hover:border-amber-700",
    },
    "BLOCK 4": {
        bar: "bg-rose-500",
        iconBg: "bg-rose-100 dark:bg-rose-950/40",
        iconColor: "text-rose-700 dark:text-rose-300",
        badgeBg: "bg-rose-200/80 dark:bg-rose-950/60",
        badgeText: "text-rose-800 dark:text-rose-200",
        footerBg: "bg-rose-100/60 dark:bg-rose-950/30",
        footerBorder: "border-none",
        cardBg: "bg-rose-50 dark:bg-rose-950/25",
        cardBorder: "border-rose-100 dark:border-rose-900/40",
        cardHoverBorder: "hover:border-rose-300 dark:hover:border-rose-700",
    },
    "BLOCK 5": {
        bar: "bg-cyan-500",
        iconBg: "bg-cyan-100 dark:bg-cyan-950/40",
        iconColor: "text-cyan-700 dark:text-cyan-300",
        badgeBg: "bg-cyan-200/80 dark:bg-cyan-950/60",
        badgeText: "text-cyan-800 dark:text-cyan-200",
        footerBg: "bg-cyan-100/60 dark:bg-cyan-950/30",
        footerBorder: "border-none",
        cardBg: "bg-cyan-50 dark:bg-cyan-950/25",
        cardBorder: "border-cyan-100 dark:border-cyan-900/40",
        cardHoverBorder: "hover:border-cyan-300 dark:hover:border-cyan-700",
    },
    "BLOCK 6": {
        bar: "bg-indigo-500",
        iconBg: "bg-indigo-100 dark:bg-indigo-950/40",
        iconColor: "text-indigo-700 dark:text-indigo-300",
        badgeBg: "bg-indigo-200/80 dark:bg-indigo-950/60",
        badgeText: "text-indigo-800 dark:text-indigo-200",
        footerBg: "bg-indigo-100/60 dark:bg-indigo-950/30",
        footerBorder: "border-none",
        cardBg: "bg-indigo-50 dark:bg-indigo-950/25",
        cardBorder: "border-indigo-100 dark:border-indigo-900/40",
        cardHoverBorder: "hover:border-indigo-300 dark:hover:border-indigo-700",
    },
    "OTHER": {
        bar: "bg-slate-500",
        iconBg: "bg-slate-100 dark:bg-slate-800",
        iconColor: "text-slate-700 dark:text-slate-300",
        badgeBg: "bg-slate-200/80 dark:bg-slate-800",
        badgeText: "text-slate-700 dark:text-slate-300",
        footerBg: "bg-slate-100/60 dark:bg-slate-900/50",
        footerBorder: "border-none",
        cardBg: "bg-slate-50 dark:bg-slate-900/30",
        cardBorder: "border-slate-200 dark:border-slate-800",
        cardHoverBorder: "hover:border-slate-300 dark:hover:border-slate-700",
    },
};

export const DEFAULT_THEME = BLOCK_THEME["OTHER"];

export function themeForBlock(block: string | null | undefined): BlockTheme {
    if (!block) return DEFAULT_THEME;
    return BLOCK_THEME[block.toUpperCase()] ?? DEFAULT_THEME;
}

export const CACHE_DURATION = 2 * 60 * 60 * 1000;
export const ROLE_CACHE_DURATION = 60 * 60 * 1000;

export const BLOCK_CATEGORIES = [
    { id: "PTS", name: "YR 1.O/PTS" },
    { id: "BLOCK 1", name: "YR 1.0/BLOCK 1" },
    { id: "BLOCK 2", name: "YR 1.1/BLOCK 2" },
    { id: "BLOCK 3", name: "YR 2.0/BLOCK 3" },
    { id: "BLOCK 4", name: "YR 2.1/BLOCK 4" },
    { id: "BLOCK 5", name: "YR 3.0/BLOCK 5" },
    { id: "BLOCK 6", name: "YR 3.1/BLOCK 6" },
    { id: "OTHER", name: "ADDITIONAL RESOURCES" },
] as const;

export const TUTOR_SUBSCRIPTION = {
    price: 1999,
    duration: "2 months",
    currency: "KES",
    features: [
        "Full access to all student resources",
        "Institutional exam creation & management",
        "Free job posting across our site",
        "Student analytics dashboard",
        "Priority support",
        "Upload unlimited resources",
        "Auto-approved uploads",
    ],
};

export const STUDENT_SUBSCRIPTION = {
    price: 399,
    duration: "2 months",
    currency: "KES",
    features: [
        "Full access to all study notes",
        "Download for offline study",
        "Video tutorials & lectures",
        "Past papers & marking schemes",
        "Case studies & practical guides",
    ],
};

export type ResourceNote = {
    id: string;
    title: string;
    description: string | null;
    unit: string | null;
    block: string | null;
    course: string | null;
    institution: string | null;
    file_url: string;
    file_type: string;
    uploaded_by: string | null;
    created_at: string;
    tags: string[] | null;
    is_featured: boolean | null;
    is_public: boolean | null;
    download_count: number | null;
    view_count: number | null;
    approved: boolean | null;
    category: string | null;
    sub_category: string | null;
    visibility: string | null;
    usage_type: string | null;
    // Cache-only fields — merged from profiles by useResourcesData.
    // Not written back to the database.
    uploader_name?: string | null;
    uploader_avatar?: string | null;
    uploader_institution?: string | null;
};