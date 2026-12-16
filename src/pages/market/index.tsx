import { useEffect, useState, useCallback, useMemo, useRef, memo } from "react";
import { supabase } from "@/lib/supabaseClient";
import { toast } from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import { TermsButton } from "@/components/ui/TermsButton";
import {
    Heart, Phone, CheckCircle, Trash2, Loader2,
    ImageIcon, Tag, Plus, Clock, ChevronLeft, History,
} from "lucide-react";
import { playSound } from "@/lib/soundManager";
import { haptic } from "@/lib/haptics";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useHomeRoute } from "@/hooks/useHomeRoute";
import { useAuth } from "@/context/AuthProvider";
import { useConnectivity } from "@/context/ConnectivityContext";
import {
    useSavedSet, toggleSave, hydrateSaved,
} from "./marketStore";

/* ------------------------------------------------------------------ */
/*  Types                                                             */
/* ------------------------------------------------------------------ */

export interface Listing {
    id: string;
    title: string;
    category: string;
    condition: string;
    price: number;
    negotiable: boolean;
    thumbnail_url: string;
    seller_name: string;
    seller_role: string;
    seller_id: string;
    seller_phone: string;
    status: string;
    is_featured: boolean;
    created_at: string;
    expires_at: string | null;
    saves_count: number;
    contact_clicks: number;
    report_count: number;
    views_count: number;
    viewed_at?: string | null;
}

interface FeedCache {
    rows: Listing[];
    nextCursor: string | null;
    ts: number;
}

const PAGE_SIZE = 20;
const CACHE_FRESH_MS = 5 * 60 * 1000;
const CACHE_HARD_STALE_MS = 30 * 60 * 1000;

/* ------------------------------------------------------------------ */
/*  Tap helper                                                        */
/* ------------------------------------------------------------------ */

export const tap = (type: "light" | "success" | "warning" = "light") => {
    try { playSound("ui-tap"); } catch { }
    try {
        if (type === "success") haptic(30);
        else if (type === "warning") haptic(40);
        else haptic(12);
    } catch { }
};

/* ------------------------------------------------------------------ */
/*  Expiry helper                                                     */
/* ------------------------------------------------------------------ */

export const getExpiryInfo = (expiresAt: string | null) => {
    if (!expiresAt) return null;
    const diff = new Date(expiresAt).getTime() - Date.now();
    if (diff <= 0) return { label: "Expired", urgent: true, expired: true };
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff / 3600000) % 24);
    const minutes = Math.floor((diff / 60000) % 60);
    if (days > 0) return { label: `${days}d ${hours}h left`, urgent: days <= 2, expired: false };
    if (hours > 0) return { label: `${hours}h ${minutes}m left`, urgent: true, expired: false };
    return { label: `${minutes}m left`, urgent: true, expired: false };
};

/* ------------------------------------------------------------------ */
/*  Cache layer                                                       */
/* ------------------------------------------------------------------ */

function cacheKey(userId: string, category: string | null, condition: string | null): string {
    return `market_feed_v1_${userId}_${category || "all"}_${condition || "all"}_fresh`;
}

function isValidListing(x: any): x is Listing {
    return x && typeof x.id === "string" && typeof x.title === "string";
}

export function readCache(key: string): FeedCache | null {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as FeedCache;
        if (!parsed || typeof parsed.ts !== "number" || !Array.isArray(parsed.rows)) return null;
        if (Date.now() - parsed.ts > CACHE_HARD_STALE_MS) {
            localStorage.removeItem(key);
            return null;
        }
        if (!parsed.rows.every(isValidListing)) return null;
        return parsed;
    } catch { return null; }
}

export function writeCache(key: string, rows: Listing[], nextCursor: string | null): void {
    try {
        localStorage.setItem(key, JSON.stringify({ rows, nextCursor, ts: Date.now() } as FeedCache));
    } catch { }
}

export function isFresh(c: FeedCache | null): boolean {
    return !!c && Date.now() - c.ts < CACHE_FRESH_MS;
}

/* ------------------------------------------------------------------ */
/*  Module-level in-flight dedupe                                     */
/* ------------------------------------------------------------------ */

const inflightFeed = new Map<string, Promise<{ rows: Listing[]; nextCursor: string | null } | null>>();

async function fetchFeedPage(
    userId: string | null,
    category: string | null,
    condition: string | null,
    cursor: string | null,
    mode: "fresh" | "seen",
): Promise<{ rows: Listing[]; nextCursor: string | null } | null> {
    const key = `${userId || "anon"}:${category || "all"}:${condition || "all"}:${cursor || "first"}:${mode}`;
    const existing = inflightFeed.get(key);
    if (existing) return existing;

    const p = (async () => {
        const { data, error } = await supabase.rpc("get_market_listings_page", {
            p_user_id: userId,
            p_category: category,
            p_condition: condition,
            p_limit: PAGE_SIZE,
            p_cursor: cursor,
            p_mode: mode,
        });
        if (error) throw error;
        const rows = (Array.isArray(data?.rows) ? data.rows : []) as Listing[];
        return { rows, nextCursor: data?.next_cursor ?? null };
    })().finally(() => inflightFeed.delete(key));

    inflightFeed.set(key, p);
    return p;
}

export async function fetchHistoryCount(userId: string | null): Promise<number> {
    if (!userId) return 0;
    try {
        const { data, error } = await supabase.rpc("get_market_history_count", { p_user_id: userId });
        if (error) return 0;
        return Number(data || 0);
    } catch { return 0; }
}

/* ------------------------------------------------------------------ */
/*  Skeleton + Stat                                                   */
/* ------------------------------------------------------------------ */

function ListingCardSkeleton() {
    return (
        <div className="rounded-2xl bg-white dark:bg-[#161b22] overflow-hidden animate-pulse">
            <div className="h-44 w-full bg-slate-100 dark:bg-white/[0.06]" />
            <div className="p-3 space-y-2.5">
                <div className="h-4 w-3/4 rounded bg-slate-100 dark:bg-white/[0.06]" />
                <div className="h-5 w-24 rounded bg-slate-100 dark:bg-white/[0.06]" />
                <div className="h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06]" />
                <div className="flex gap-2 pt-1">
                    <div className="flex-1 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06]" />
                    <div className="flex-1 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06]" />
                </div>
            </div>
        </div>
    );
}

export const Stat = memo(function Stat({ label, value, tone }: { label: string; value: number; tone?: "rose" }) {
    return (
        <div className="flex flex-col items-center text-center">
            <span className={`text-[12px] font-bold tabular-nums leading-none mb-0.5 ${tone === "rose" ? "text-rose-600 dark:text-rose-400" : "text-slate-900 dark:text-white"}`}>
                {value}
            </span>
            <span className="leading-none">{label}</span>
        </div>
    );
});

/* ------------------------------------------------------------------ */
/*  ListingCard — exported, reused by MarketHistory                   */
/* ------------------------------------------------------------------ */

export const ListingCard = memo(function ListingCard({
    l, isOwner, isSaved, isDeleting,
    onOpen, onSave, onContact, onMarkSold, onDelete,
    showViewedChip = false,
}: {
    l: Listing;
    isOwner: boolean;
    isSaved: boolean;
    isDeleting: boolean;
    onOpen: (id: string) => void;
    onSave?: (l: Listing, e: any) => void;
    onContact?: (l: Listing, e: any) => void;
    onMarkSold?: (id: string, e: any, status: string) => void;
    onDelete?: (id: string, e: any) => void;
    showViewedChip?: boolean;
}) {
    const expiry = getExpiryInfo(l.expires_at);

    const viewedAgo = useMemo(() => {
        if (!showViewedChip || !l.viewed_at) return null;
        const diff = Date.now() - new Date(l.viewed_at).getTime();
        if (diff < 60000) return "just now";
        const mins = Math.floor(diff / 60000);
        if (mins < 60) return `${mins}m ago`;
        const hrs = Math.floor(mins / 60);
        if (hrs < 24) return `${hrs}h ago`;
        const days = Math.floor(hrs / 24);
        return `${days}d ago`;
    }, [showViewedChip, l.viewed_at]);

    return (
        <article className="rounded-2xl bg-white dark:bg-[#161b22] overflow-hidden">
            <button
                onClick={() => { tap(); onOpen(l.id); }}
                className="relative w-full aspect-[4/3] overflow-hidden bg-slate-100 dark:bg-white/[0.06] block"
                style={{ touchAction: "manipulation" }}
                aria-label={`Open ${l.title}`}
            >
                {l.thumbnail_url ? (
                    <img
                        src={l.thumbnail_url}
                        className="h-full w-full object-cover"
                        alt={l.title}
                        loading="lazy"
                        decoding="async"
                        onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
                    />
                ) : (
                    <div className="h-full w-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 gap-1.5">
                        <ImageIcon className="h-7 w-7" />
                        <span className="text-[9px] font-bold uppercase tracking-wider">No image</span>
                    </div>
                )}
                <div className="absolute top-2 left-2 flex flex-col gap-1">
                    {l.is_featured && (
                        <span className="bg-amber-500 text-white text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full">
                            Featured
                        </span>
                    )}
                    {l.status === "sold" && (
                        <span className="bg-rose-600 text-white text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full">
                            Sold
                        </span>
                    )}
                </div>
                {expiry && !expiry.expired && (
                    <div className="absolute top-2 right-2">
                        <span className={`inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${expiry.urgent ? "bg-rose-600/90 text-white" : "bg-black/60 text-white"}`}>
                            <Clock className="h-2.5 w-2.5" />
                            {expiry.label}
                        </span>
                    </div>
                )}
                <div className="absolute bottom-2 right-2">
                    <span className="bg-black/60 text-white text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full">
                        {l.category.replace(/_/g, " ")}
                    </span>
                </div>
            </button>

            <div className="p-3 space-y-2.5">
                {viewedAgo && (
                    <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <History className="h-3 w-3" />
                        Viewed {viewedAgo}
                    </div>
                )}

                <div>
                    <button
                        onClick={() => { tap(); onOpen(l.id); }}
                        className="w-full text-left"
                        style={{ touchAction: "manipulation" }}
                    >
                        <h3 className="text-[14px] font-bold text-slate-900 dark:text-white leading-snug line-clamp-2">
                            {l.title}
                        </h3>
                    </button>
                    <div className="flex items-center justify-between mt-1">
                        <p className="text-[15px] font-bold text-slate-900 dark:text-white tabular-nums">
                            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mr-1">
                                KES
                            </span>
                            {Number(l.price).toLocaleString()}
                            {l.negotiable && (
                                <span className="ml-1.5 text-[9px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                                    Negotiable
                                </span>
                            )}
                        </p>
                        <span className="text-[9px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 px-1.5 py-0.5 rounded-full">
                            {l.condition.replace(/_/g, " ")}
                        </span>
                    </div>
                </div>

                <div className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-[#0d1117]">
                    <div className="h-7 w-7 rounded-full bg-blue-100 dark:bg-blue-400/10 flex items-center justify-center text-blue-600 dark:text-blue-400 text-[10px] font-bold shrink-0">
                        {l.seller_name?.[0] || "?"}
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold text-slate-900 dark:text-white truncate leading-tight">
                            {l.seller_name}
                        </p>
                        <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {l.seller_role}
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-4 gap-1 text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <Stat label="Views" value={l.views_count} />
                    <Stat label="Saves" value={l.saves_count} />
                    <Stat label="Contact" value={l.contact_clicks} />
                    <Stat label="Reports" value={l.report_count} tone="rose" />
                </div>

                <div className="flex gap-1.5 pt-1">
                    {!isOwner && onSave && onContact && (
                        <>
                            <button
                                onClick={(e) => onSave(l, e)}
                                className={`flex-1 h-10 rounded-xl text-[12px] font-bold flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform ${isSaved ? "bg-blue-50 dark:bg-blue-400/10 text-blue-700 dark:text-blue-400" : "bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200"}`}
                                style={{ touchAction: "manipulation" }}
                            >
                                <Heart className="h-3.5 w-3.5" fill={isSaved ? "currentColor" : "none"} strokeWidth={2.25} />
                                {isSaved ? "Saved" : "Save"}
                            </button>
                            <button
                                onClick={(e) => onContact(l, e)}
                                className="flex-1 h-10 rounded-xl bg-emerald-600 text-white text-[12px] font-bold flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform"
                                style={{ touchAction: "manipulation" }}
                            >
                                <Phone className="h-3.5 w-3.5" />
                                Chat
                            </button>
                        </>
                    )}
                    {isOwner && onMarkSold && onDelete && (
                        <>
                            <button
                                onClick={(e) => onMarkSold(l.id, e, l.status)}
                                className={`flex-1 h-10 rounded-xl text-[12px] font-bold text-white flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform ${l.status === "sold" ? "bg-slate-600" : "bg-blue-600"}`}
                                style={{ touchAction: "manipulation" }}
                            >
                                <CheckCircle className="h-3.5 w-3.5" />
                                {l.status === "sold" ? "Sold" : "Mark sold"}
                            </button>
                            <button
                                onClick={(e) => onDelete(l.id, e)}
                                disabled={isDeleting}
                                className="h-10 w-10 rounded-xl bg-rose-50 dark:bg-rose-400/10 text-rose-700 dark:text-rose-400 flex items-center justify-center active:scale-[0.92] transition-transform disabled:opacity-60"
                                style={{ touchAction: "manipulation" }}
                                aria-label="Delete listing"
                            >
                                {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                            </button>
                        </>
                    )}
                </div>
            </div>
        </article>
    );
});

/* ------------------------------------------------------------------ */
/*  Main                                                              */
/* ------------------------------------------------------------------ */

export default function MarketFeed() {
    const navigate = useNavigate();
    const { user } = useAuth();
    const userId = user?.id ?? null;
    const { isOnline } = useConnectivity();
    const home = useHomeRoute();

    // saved set comes from store — instant across screens, no per-mount query
    const savedSet = useSavedSet(userId);

    const [listings, setListings] = useState<Listing[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
    const [conditionFilter, setConditionFilter] = useState<string | null>(null);
    const [deletingIds, setDeletingIds] = useState<string[]>([]);
    const [historyCount, setHistoryCount] = useState<number>(0);
    const [newItemsCount, setNewItemsCount] = useState<number>(0);

    const mountedRef = useRef(true);
    useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
    }, []);

    /* ── Hydrate saved once per session (store caches it) ── */
    useEffect(() => {
        if (userId) { hydrateSaved(userId).catch(() => { }); }
    }, [userId]);

    /* ── History badge ── */
    useEffect(() => {
        if (!userId) { setHistoryCount(0); return; }
        let cancelled = false;
        fetchHistoryCount(userId).then((n) => { if (!cancelled) setHistoryCount(n); });
        return () => { cancelled = true; };
    }, [userId]);

    /* ── Feed: cache-first ── */
    const ckey = useMemo(
        () => (userId ? cacheKey(userId, categoryFilter, conditionFilter) : ""),
        [userId, categoryFilter, conditionFilter]
    );

    useEffect(() => {
        if (!userId) { setLoading(false); setListings([]); setNextCursor(null); return; }

        let cancelled = false;
        const cached = readCache(ckey);

        if (cached) {
            setListings(cached.rows);
            setNextCursor(cached.nextCursor);
            setLoading(false);
        } else {
            setLoading(true);
        }

        if (isFresh(cached)) {
            setNewItemsCount(0);
            return () => { cancelled = true; };
        }

        if (!isOnline) {
            if (!cached) setLoading(false);
            return () => { cancelled = true; };
        }

        (async () => {
            try {
                const page = await fetchFeedPage(userId, categoryFilter, conditionFilter, null, "fresh");
                if (cancelled || !page) return;

                if (cached && cached.rows.length > 0 && page.rows.length > 0) {
                    const topCached = new Date(cached.rows[0].created_at).getTime();
                    const newer = page.rows.filter(
                        (r) => new Date(r.created_at).getTime() > topCached
                    ).length;
                    setNewItemsCount(newer);
                } else {
                    setNewItemsCount(0);
                }

                setListings(page.rows);
                setNextCursor(page.nextCursor);
                writeCache(ckey, page.rows, page.nextCursor);
            } catch (err: any) {
                console.error("[MarketFeed] fetch failed:", err?.message);
                if (!cancelled && !cached) toast.error("Failed to load listings");
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();

        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId, ckey, isOnline]);

    /* ── Load more ── */
    const loadMore = useCallback(async () => {
        if (!userId || !nextCursor || loadingMore) return;
        setLoadingMore(true);
        try {
            const page = await fetchFeedPage(userId, categoryFilter, conditionFilter, nextCursor, "fresh");
            if (!mountedRef.current || !page) return;
            setListings((prev) => {
                const seen = new Set(prev.map((x) => x.id));
                const merged = [...prev, ...page.rows.filter((r) => !seen.has(r.id))];
                writeCache(ckey, merged, page.nextCursor);
                return merged;
            });
            setNextCursor(page.nextCursor);
        } catch (err: any) {
            console.error("[MarketFeed] load more failed:", err?.message);
            toast.error("Could not load more");
        } finally {
            if (mountedRef.current) setLoadingMore(false);
        }
    }, [userId, nextCursor, loadingMore, categoryFilter, conditionFilter, ckey]);

    /* ── Save — delegated to store (optimistic + rollback) ── */
    const handleSave = useCallback(async (listing: Listing, e: any) => {
        e.stopPropagation();
        if (!userId) { toast.error("Sign in to save a listing"); return; }
        tap();
        const wasSaved = savedSet.has(listing.id);

        // optimistic count update (store flips savedSet; UI re-renders via useSyncExternalStore)
        setListings((prev) => prev.map((l) =>
            l.id === listing.id
                ? { ...l, saves_count: Math.max(0, l.saves_count + (wasSaved ? -1 : 1)) }
                : l
        ));

        try {
            await toggleSave(userId, listing.id);
            toast.success(wasSaved ? "Removed from wishlist" : "Saved");
        } catch {
            // rollback count on failure
            setListings((prev) => prev.map((l) =>
                l.id === listing.id
                    ? { ...l, saves_count: Math.max(0, l.saves_count + (wasSaved ? 1 : -1)) }
                    : l
            ));
            toast.error(wasSaved ? "Failed to remove from wishlist" : "Failed to save listing");
        }
    }, [userId, savedSet]);

    /* ── Contact ── */
    const handleContact = useCallback(async (listing: Listing, e: any) => {
        e.stopPropagation();
        if (!userId) { toast.error("Sign in to contact the seller"); return; }
        tap();
        const prevListings = listings;
        setListings((prev) => prev.map((l) =>
            l.id === listing.id ? { ...l, contact_clicks: l.contact_clicks + 1 } : l
        ));
        try {
            const { error } = await supabase.rpc("record_market_action", {
                p_listing_id: listing.id, p_action: "contact",
            });
            if (error) throw error;
        } catch (err: any) {
            console.error("[MarketFeed] contact action failed:", err?.message);
            setListings(prevListings);
            toast.error("Failed to register contact");
            return;
        }
        const phone = listing.seller_phone.replace(/\D/g, "");
        const message = encodeURIComponent(
            `Hi ${listing.seller_name}, I am interested in your "${listing.title}" listed on NursMartt. Could we discuss?`
        );
        window.open(`https://wa.me/${phone}?text=${message}`, "_blank");
    }, [userId, listings]);

    /* ── Mark sold ── */
    const markSold = useCallback(async (id: string, e: any, currentStatus: string) => {
        e.stopPropagation();
        tap();
        const newStatus = currentStatus === "sold" ? "active" : "sold";
        const prevListings = listings;
        setListings((prev) => prev.map((l) => (l.id === id ? { ...l, status: newStatus } : l)));
        try {
            const { error } = await supabase.from("market_listings")
                .update({ status: newStatus }).eq("id", id);
            if (error) throw error;
            toast.success(newStatus === "sold" ? "Marked as sold" : "Reverted to active");
        } catch (err: any) {
            console.error("[MarketFeed] markSold failed:", err?.message);
            setListings(prevListings);
            toast.error("Failed to update status");
        }
    }, [listings]);

    /* ── Delete ── */
    const deleteListing = useCallback(async (id: string, e: any) => {
        e.stopPropagation();
        if (!window.confirm("Delete this listing?")) return;
        tap("warning");
        const prev = listings;
        setListings((p) => p.filter((l) => l.id !== id));
        setDeletingIds((p) => [...p, id]);
        try {
            const { error } = await supabase.from("market_listings").delete().eq("id", id);
            if (error) throw error;
            toast.success("Listing deleted");
            writeCache(ckey, prev.filter((l) => l.id !== id), nextCursor);
        } catch (err: any) {
            console.error("[MarketFeed] delete failed:", err?.message);
            setListings(prev);
            toast.error("Failed to delete: " + (err?.message || "Unknown"));
        } finally {
            setDeletingIds((p) => p.filter((d) => d !== id));
        }
    }, [listings, ckey, nextCursor]);

    const handleBack = useCallback(() => {
        tap();
        navigate(home, { replace: false });
    }, [navigate, home]);

    const onOpen = useCallback((id: string) => navigate(`/market/${id}`), [navigate]);

    const hasActiveFilter = !!(categoryFilter || conditionFilter);
    const allSeen = !loading && listings.length === 0 && !hasActiveFilter && historyCount > 0;

    return (
        <div className="fixed inset-0 flex flex-col bg-slate-50 dark:bg-[#0d1117]">
            <header className="shrink-0 flex items-center gap-2 px-2 h-14 bg-white dark:bg-[#0d1117] border-0 z-30 safe-top">
                <button
                    onClick={handleBack}
                    aria-label="Back to dashboard"
                    className="h-10 w-10 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 active:bg-slate-100 dark:active:bg-white/5"
                    style={{ touchAction: "manipulation" }}
                >
                    <ChevronLeft className="h-5 w-5" strokeWidth={2.5} />
                </button>
                <div className="flex-1 min-w-0">
                    <h1 className="text-base font-bold leading-tight truncate text-slate-900 dark:text-white">
                        NursMartt
                    </h1>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate">
                        {listings.length} fresh listing{listings.length === 1 ? "" : "s"}
                    </p>
                </div>
                <button
                    onClick={() => { tap(); navigate("/market/history"); }}
                    aria-label="View history"
                    className="relative h-10 w-10 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 active:bg-slate-100 dark:active:bg-white/5 shrink-0"
                    style={{ touchAction: "manipulation" }}
                >
                    <History className="h-5 w-5" strokeWidth={2.25} />
                    {historyCount > 0 && (
                        <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-blue-600 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                            {historyCount > 99 ? "99+" : historyCount}
                        </span>
                    )}
                </button>
                <button
                    onClick={() => { tap(); navigate("/market/my-listings"); }}
                    className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 text-[11px] font-bold shrink-0 active:scale-[0.97] transition-transform"
                    style={{ touchAction: "manipulation" }}
                >
                    My listings
                </button>
            </header>

            <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
                <div className="w-full max-w-3xl mx-auto px-4 py-4 pb-24 space-y-3 safe-bottom">
                    <div className="flex items-center gap-2">
                        <div className="flex-1 flex items-center gap-1">
                            <Select
                                value={categoryFilter || "all"}
                                onValueChange={(v) => { tap(); setCategoryFilter(v === "all" ? null : v); }}
                            >
                                <SelectTrigger className="h-10 rounded-xl border-0 bg-slate-100 dark:bg-white/[0.06] text-[11px] font-bold text-slate-700 dark:text-slate-200 px-2.5">
                                    <SelectValue placeholder="All categories" />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl bg-white dark:bg-[#161b22] border-slate-200/70 dark:border-white/[0.06]">
                                    <SelectItem value="all" className="text-[12px] font-semibold">All categories</SelectItem>
                                    <SelectItem value="textbook" className="text-[12px] font-semibold">Textbook</SelectItem>
                                    <SelectItem value="equipment" className="text-[12px] font-semibold">Equipment</SelectItem>
                                    <SelectItem value="uniform" className="text-[12px] font-semibold">Uniform</SelectItem>
                                    <SelectItem value="hostel_item" className="text-[12px] font-semibold">Hostel item</SelectItem>
                                    <SelectItem value="nck_material" className="text-[12px] font-semibold">NCK material</SelectItem>
                                </SelectContent>
                            </Select>

                            <Select
                                value={conditionFilter || "all"}
                                onValueChange={(v) => { tap(); setConditionFilter(v === "all" ? null : v); }}
                            >
                                <SelectTrigger className="h-10 rounded-xl border-0 bg-slate-100 dark:bg-white/[0.06] text-[11px] font-bold text-slate-700 dark:text-slate-200 px-2.5">
                                    <SelectValue placeholder="Any condition" />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl bg-white dark:bg-[#161b22] border-slate-200/70 dark:border-white/[0.06]">
                                    <SelectItem value="all" className="text-[12px] font-semibold">Any condition</SelectItem>
                                    <SelectItem value="new" className="text-[12px] font-semibold">New</SelectItem>
                                    <SelectItem value="like_new" className="text-[12px] font-semibold">Like new</SelectItem>
                                    <SelectItem value="good" className="text-[12px] font-semibold">Good</SelectItem>
                                    <SelectItem value="fair" className="text-[12px] font-semibold">Fair</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        {hasActiveFilter && (
                            <button
                                onClick={() => { tap(); setCategoryFilter(null); setConditionFilter(null); }}
                                className="h-10 px-3 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 text-[11px] font-bold shrink-0 active:scale-[0.97] transition-transform"
                                style={{ touchAction: "manipulation" }}
                            >
                                Clear
                            </button>
                        )}
                    </div>

                    {newItemsCount > 0 && (
                        <div className="flex justify-center">
                            <span className="inline-flex items-center gap-1.5 px-3 h-8 rounded-full bg-blue-50 dark:bg-blue-400/10 text-blue-700 dark:text-blue-300 text-[11px] font-bold">
                                {newItemsCount} new item{newItemsCount === 1 ? "" : "s"} since your last visit
                            </span>
                        </div>
                    )}

                    <button
                        onClick={() => { tap("success"); navigate("/market/create"); }}
                        className="w-full h-11 rounded-xl bg-blue-600 text-white text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.97] transition-transform"
                        style={{ touchAction: "manipulation" }}
                    >
                        <Plus className="h-4 w-4" />
                        Sell an item
                    </button>

                    {loading ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {[...Array(4)].map((_, i) => <ListingCardSkeleton key={i} />)}
                        </div>
                    ) : listings.length === 0 ? (
                        <div className="rounded-2xl bg-white dark:bg-[#161b22] p-8 text-center space-y-3">
                            <div className="h-14 w-14 rounded-full bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center mx-auto">
                                <Tag className="h-6 w-6 text-slate-400 dark:text-slate-500" />
                            </div>
                            <div>
                                <p className="text-sm font-bold text-slate-900 dark:text-white">
                                    {allSeen ? "You've seen everything" : hasActiveFilter ? "No matches" : "No listings yet"}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 max-w-[260px] mx-auto leading-snug">
                                    {allSeen
                                        ? "All current listings are in your history. Check back later for new items."
                                        : hasActiveFilter
                                            ? "Try adjusting your filters or clear them to see everything."
                                            : "Be the first to list something for sale."}
                                </p>
                            </div>
                            {allSeen && (
                                <button
                                    onClick={() => { tap(); navigate("/market/history"); }}
                                    className="h-10 px-4 rounded-xl bg-blue-600 text-white text-[12px] font-bold active:scale-[0.97] transition-transform inline-flex items-center gap-1.5"
                                    style={{ touchAction: "manipulation" }}
                                >
                                    <History className="h-3.5 w-3.5" />
                                    Open History
                                </button>
                            )}
                            {!allSeen && !hasActiveFilter && (
                                <button
                                    onClick={() => { tap("success"); navigate("/market/create"); }}
                                    className="h-10 px-4 rounded-xl bg-blue-600 text-white text-[12px] font-bold active:scale-[0.97] transition-transform inline-flex items-center gap-1.5"
                                    style={{ touchAction: "manipulation" }}
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    Post first listing
                                </button>
                            )}
                        </div>
                    ) : (
                        <>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {listings.map((l) => (
                                    <ListingCard
                                        key={l.id}
                                        l={l}
                                        isOwner={userId === l.seller_id}
                                        isSaved={savedSet.has(l.id)}
                                        isDeleting={deletingIds.includes(l.id)}
                                        onOpen={onOpen}
                                        onSave={handleSave}
                                        onContact={handleContact}
                                        onMarkSold={markSold}
                                        onDelete={deleteListing}
                                    />
                                ))}
                            </div>

                            {nextCursor && (
                                <div className="pt-2 flex justify-center">
                                    <button
                                        onClick={loadMore}
                                        disabled={loadingMore}
                                        className="h-10 px-4 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 text-[12px] font-bold inline-flex items-center gap-1.5 active:scale-[0.97] transition-transform disabled:opacity-60"
                                        style={{ touchAction: "manipulation" }}
                                    >
                                        {loadingMore ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                                        {loadingMore ? "Loading…" : "Load more"}
                                    </button>
                                </div>
                            )}
                        </>
                    )}

                    <div className="pt-2 flex justify-center">
                        <TermsButton />
                    </div>
                </div>
            </main>
        </div>
    );
}