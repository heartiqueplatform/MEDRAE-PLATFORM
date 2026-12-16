import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { supabase } from "@/lib/supabaseClient";
import { toast } from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, History, Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
import { useConnectivity } from "@/context/ConnectivityContext";
import {
    ListingCard,
    tap,
    type Listing,
} from "./index";
import {
    useSavedSet, toggleSave, hydrateSaved,
} from "./marketStore";

interface FeedCache {
    rows: Listing[];
    nextCursor: string | null;
    ts: number;
}

const PAGE_SIZE = 20;
const CACHE_FRESH_MS = 5 * 60 * 1000;
const CACHE_HARD_STALE_MS = 30 * 60 * 1000;

function cacheKey(userId: string): string {
    return `market_history_v1_${userId}_seen`;
}

function readHistoryCache(key: string): FeedCache | null {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as FeedCache;
        if (!parsed || typeof parsed.ts !== "number" || !Array.isArray(parsed.rows)) return null;
        if (Date.now() - parsed.ts > CACHE_HARD_STALE_MS) {
            localStorage.removeItem(key);
            return null;
        }
        return parsed;
    } catch { return null; }
}

function writeHistoryCache(key: string, rows: Listing[], nextCursor: string | null): void {
    try {
        localStorage.setItem(key, JSON.stringify({ rows, nextCursor, ts: Date.now() } as FeedCache));
    } catch { }
}

function isFresh(c: FeedCache | null): boolean {
    return !!c && Date.now() - c.ts < CACHE_FRESH_MS;
}

const inflightHistory = new Map<string, Promise<{ rows: Listing[]; nextCursor: string | null } | null>>();

async function fetchHistoryPage(
    userId: string,
    cursor: string | null,
): Promise<{ rows: Listing[]; nextCursor: string | null } | null> {
    const key = `${userId}:${cursor || "first"}`;
    const existing = inflightHistory.get(key);
    if (existing) return existing;

    const p = (async () => {
        const { data, error } = await supabase.rpc("get_market_listings_page", {
            p_user_id: userId,
            p_category: null,
            p_condition: null,
            p_limit: PAGE_SIZE,
            p_cursor: cursor,
            p_mode: "seen",
        });
        if (error) throw error;
        const rows = (Array.isArray(data?.rows) ? data.rows : []) as Listing[];
        return { rows, nextCursor: data?.next_cursor ?? null };
    })().finally(() => inflightHistory.delete(key));

    inflightHistory.set(key, p);
    return p;
}

function HistorySkeleton() {
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 animate-pulse">
            {[1, 2, 3, 4].map((i) => (
                <div key={i} className="rounded-2xl bg-white dark:bg-[#161b22] overflow-hidden">
                    <div className="h-44 w-full bg-slate-100 dark:bg-white/[0.06]" />
                    <div className="p-3 space-y-2.5">
                        <div className="h-3 w-24 rounded bg-slate-100 dark:bg-white/[0.06]" />
                        <div className="h-4 w-3/4 rounded bg-slate-100 dark:bg-white/[0.06]" />
                        <div className="h-5 w-24 rounded bg-slate-100 dark:bg-white/[0.06]" />
                    </div>
                </div>
            ))}
        </div>
    );
}

export default function MarketHistory() {
    const navigate = useNavigate();
    const { user } = useAuth();
    const userId = user?.id ?? null;
    const { isOnline } = useConnectivity();
    const savedSet = useSavedSet(userId);

    const [listings, setListings] = useState<Listing[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [nextCursor, setNextCursor] = useState<string | null>(null);

    const mountedRef = useRef(true);
    useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
    }, []);

    useEffect(() => {
        if (userId) hydrateSaved(userId).catch(() => { });
    }, [userId]);

    const ckey = useMemo(() => (userId ? cacheKey(userId) : ""), [userId]);

    useEffect(() => {
        if (!userId) { setLoading(false); setListings([]); return; }

        let cancelled = false;
        const cached = readHistoryCache(ckey);

        if (cached) {
            setListings(cached.rows);
            setNextCursor(cached.nextCursor);
            setLoading(false);
        } else {
            setLoading(true);
        }

        if (isFresh(cached)) return () => { cancelled = true; };
        if (!isOnline) {
            if (!cached) setLoading(false);
            return () => { cancelled = true; };
        }

        (async () => {
            try {
                const page = await fetchHistoryPage(userId, null);
                if (cancelled || !page) return;
                setListings(page.rows);
                setNextCursor(page.nextCursor);
                writeHistoryCache(ckey, page.rows, page.nextCursor);
            } catch (err: any) {
                console.error("[MarketHistory] fetch failed:", err?.message);
                if (!cancelled && !cached) toast.error("Failed to load history");
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();

        return () => { cancelled = true; };
    }, [userId, ckey, isOnline]);

    const loadMore = useCallback(async () => {
        if (!userId || !nextCursor || loadingMore) return;
        setLoadingMore(true);
        try {
            const page = await fetchHistoryPage(userId, nextCursor);
            if (!mountedRef.current || !page) return;
            setListings((prev) => {
                const seen = new Set(prev.map((x) => x.id));
                const merged = [...prev, ...page.rows.filter((r) => !seen.has(r.id))];
                writeHistoryCache(ckey, merged, page.nextCursor);
                return merged;
            });
            setNextCursor(page.nextCursor);
        } catch (err: any) {
            console.error("[MarketHistory] load more failed:", err?.message);
            toast.error("Could not load more");
        } finally {
            if (mountedRef.current) setLoadingMore(false);
        }
    }, [userId, nextCursor, loadingMore, ckey]);

    const handleSave = useCallback(async (listing: Listing, e: any) => {
        e.stopPropagation();
        if (!userId) { toast.error("Sign in to save a listing"); return; }
        tap();
        const wasSaved = savedSet.has(listing.id);
        setListings((prev) => prev.map((l) =>
            l.id === listing.id
                ? { ...l, saves_count: Math.max(0, l.saves_count + (wasSaved ? -1 : 1)) }
                : l
        ));
        try {
            await toggleSave(userId, listing.id);
            toast.success(wasSaved ? "Removed from wishlist" : "Saved");
        } catch {
            setListings((prev) => prev.map((l) =>
                l.id === listing.id
                    ? { ...l, saves_count: Math.max(0, l.saves_count + (wasSaved ? 1 : -1)) }
                    : l
            ));
            toast.error(wasSaved ? "Failed to remove from wishlist" : "Failed to save listing");
        }
    }, [userId, savedSet]);

    const handleContact = useCallback(async (listing: Listing, e: any) => {
        e.stopPropagation();
        if (!userId) { toast.error("Sign in to contact the seller"); return; }
        tap();
        try {
            const { error } = await supabase.rpc("record_market_action", {
                p_listing_id: listing.id, p_action: "contact",
            });
            if (error) throw error;
        } catch {
            toast.error("Failed to register contact");
            return;
        }
        const phone = listing.seller_phone.replace(/\D/g, "");
        const message = encodeURIComponent(
            `Hi ${listing.seller_name}, I am interested in your "${listing.title}" listed on NursMartt. Could we discuss?`
        );
        window.open(`https://wa.me/${phone}?text=${message}`, "_blank");
    }, [userId]);

    const handleBack = useCallback(() => {
        tap();
        navigate("/market", { replace: false });
    }, [navigate]);

    const onOpen = useCallback((id: string) => navigate(`/market/${id}`), [navigate]);

    return (
        <div className="fixed inset-0 flex flex-col bg-slate-50 dark:bg-[#0d1117]">
            <header className="shrink-0 flex items-center gap-2 px-2 h-14 bg-white dark:bg-[#0d1117] border-0 z-30 safe-top">
                <button
                    onClick={handleBack}
                    aria-label="Back to marketplace"
                    className="h-10 w-10 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 active:bg-slate-100 dark:active:bg-white/5"
                    style={{ touchAction: "manipulation" }}
                >
                    <ChevronLeft className="h-5 w-5" strokeWidth={2.5} />
                </button>
                <div className="flex-1 min-w-0">
                    <h1 className="text-base font-bold leading-tight truncate text-slate-900 dark:text-white">
                        Recently viewed
                    </h1>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate">
                        {listings.length} item{listings.length === 1 ? "" : "s"} in your history
                    </p>
                </div>
            </header>

            <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
                <div className="w-full max-w-3xl mx-auto px-4 py-4 pb-24 space-y-3 safe-bottom">
                    {loading ? (
                        <HistorySkeleton />
                    ) : listings.length === 0 ? (
                        <div className="rounded-2xl bg-white dark:bg-[#161b22] p-8 text-center space-y-3">
                            <div className="h-14 w-14 rounded-full bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center mx-auto">
                                <History className="h-6 w-6 text-slate-400 dark:text-slate-500" />
                            </div>
                            <div>
                                <p className="text-sm font-bold text-slate-900 dark:text-white">
                                    Nothing viewed yet
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 max-w-[260px] mx-auto leading-snug">
                                    Listings you open will appear here so you can find them again.
                                </p>
                            </div>
                            <button
                                onClick={() => { tap(); navigate("/market"); }}
                                className="h-10 px-4 rounded-xl bg-blue-600 text-white text-[12px] font-bold active:scale-[0.97] transition-transform"
                                style={{ touchAction: "manipulation" }}
                            >
                                Browse marketplace
                            </button>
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
                                        isDeleting={false}
                                        onOpen={onOpen}
                                        onSave={handleSave}
                                        onContact={handleContact}
                                        showViewedChip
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
                </div>
            </main>
        </div>
    );
}