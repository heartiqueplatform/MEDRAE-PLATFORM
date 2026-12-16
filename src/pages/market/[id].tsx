import { TermsButton } from "@/components/ui/TermsButton";
import { useEffect, useState, useCallback, useRef, useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/lib/supabaseClient";
import { toast } from "react-hot-toast";
import {
    ChevronLeft, CheckCircle, Heart, Info, Phone, ShieldAlert, X,
} from "lucide-react";
import { CenteredModal } from "@/components/ui/CenteredModal";
import { playSound } from "@/lib/soundManager";
import { haptic } from "@/lib/haptics";
import { useAuth } from "@/context/AuthProvider";
import { useConnectivity } from "@/context/ConnectivityContext";
import { UserAvatar } from "@/components/ui/Avatar";
import {
    useSavedSet, useReportedSet,
    toggleSave, markReported,
    hydrateSaved, hydrateReported,
} from "./marketStore";

/* ------------------------------------------------------------------ */
/*  Types                                                             */
/* ------------------------------------------------------------------ */

interface Listing {
    id: string;
    title: string;
    description: string;
    category: string;
    condition: string;
    price: number;
    negotiable: boolean;
    currency: string;
    thumbnail_url: string;
    image_urls: string[];
    seller_name: string;
    seller_role: string;
    seller_phone: string;
    seller_avatar: string;
    status: string;
    is_featured: boolean;
    created_at: string;
    views_count?: number;
    saves_count?: number;
    contact_clicks?: number;
    expires_at?: string | null;
}

interface DetailCache {
    listing: Listing;
    ts: number;
}

const CACHE_FRESH_MS = 3 * 60 * 1000;
const CACHE_HARD_STALE_MS = 30 * 60 * 1000;
const REPORT_REASONS = [
    "Incorrect or misleading information",
    "Spam or promotional content",
    "Prohibited or unsafe item",
    "Copyright violation",
    "Duplicate listing",
    "Other",
];

/* ------------------------------------------------------------------ */
/*  Tap helper                                                        */
/* ------------------------------------------------------------------ */

const tap = (type: "light" | "success" | "warning" = "light") => {
    try { playSound("ui-tap"); } catch { }
    try {
        if (type === "success") haptic(30);
        else if (type === "warning") haptic(40);
        else haptic(12);
    } catch { }
};

/* ------------------------------------------------------------------ */
/*  Detail cache (user-scoped, TTL, shape-validated)                  */
/* ------------------------------------------------------------------ */

function cacheKey(userId: string, listingId: string): string {
    return `market_detail_v1_${userId}_${listingId}`;
}

function readCache(key: string): DetailCache | null {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as DetailCache;
        if (!parsed || typeof parsed.ts !== "number" || !parsed.listing) return null;
        if (Date.now() - parsed.ts > CACHE_HARD_STALE_MS) {
            localStorage.removeItem(key);
            return null;
        }
        if (typeof parsed.listing.id !== "string" || typeof parsed.listing.title !== "string") return null;
        return parsed;
    } catch { return null; }
}

function writeCache(key: string, listing: Listing): void {
    try {
        localStorage.setItem(key, JSON.stringify({ listing, ts: Date.now() }));
    } catch { }
}

function isFresh(c: DetailCache | null): boolean {
    return !!c && Date.now() - c.ts < CACHE_FRESH_MS;
}

/* ------------------------------------------------------------------ */
/*  Skeleton                                                          */
/* ------------------------------------------------------------------ */

function DetailSkeleton({ onBack }: { onBack: () => void }) {
    return (
        <div className="fixed inset-0 flex flex-col bg-slate-50 dark:bg-[#0d1117]">
            <Header onBack={onBack} title="Listing" subtitle="Loading…" />
            <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
                <div className="w-full max-w-3xl mx-auto px-4 py-4 pb-24 space-y-3 safe-bottom animate-pulse">
                    <div className="rounded-2xl bg-white dark:bg-[#161b22] overflow-hidden">
                        <div className="aspect-square w-full bg-slate-100 dark:bg-white/[0.06]" />
                        <div className="flex gap-1.5 p-2">
                            {[1, 2, 3, 4].map((i) => (
                                <div key={i} className="w-14 h-14 rounded-lg bg-slate-100 dark:bg-white/[0.06]" />
                            ))}
                        </div>
                    </div>
                    <div className="rounded-2xl bg-white dark:bg-[#161b22] p-4 space-y-3">
                        <div className="h-3 w-20 rounded bg-slate-100 dark:bg-white/[0.06]" />
                        <div className="h-5 w-3/4 rounded bg-slate-100 dark:bg-white/[0.06]" />
                        <div className="h-7 w-32 rounded bg-slate-100 dark:bg-white/[0.06]" />
                        <div className="h-11 rounded-xl bg-slate-100 dark:bg-white/[0.06]" />
                        <div className="grid grid-cols-2 gap-2">
                            <div className="h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06]" />
                            <div className="h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06]" />
                        </div>
                    </div>
                    <div className="rounded-2xl bg-white dark:bg-[#161b22] p-4 space-y-2">
                        <div className="h-4 w-24 rounded bg-slate-100 dark:bg-white/[0.06]" />
                        <div className="h-3 w-full rounded bg-slate-100 dark:bg-white/[0.06]" />
                        <div className="h-3 w-5/6 rounded bg-slate-100 dark:bg-white/[0.06]" />
                        <div className="h-3 w-4/6 rounded bg-slate-100 dark:bg-white/[0.06]" />
                    </div>
                    <div className="rounded-2xl bg-white dark:bg-[#161b22] p-4 space-y-3">
                        <div className="h-3 w-20 rounded bg-slate-100 dark:bg-white/[0.06]" />
                        <div className="flex items-center gap-3">
                            <div className="h-12 w-12 rounded-xl bg-slate-100 dark:bg-white/[0.06]" />
                            <div className="space-y-1.5">
                                <div className="h-4 w-32 rounded bg-slate-100 dark:bg-white/[0.06]" />
                                <div className="h-3 w-24 rounded bg-slate-100 dark:bg-white/[0.06]" />
                            </div>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Main                                                              */
/* ------------------------------------------------------------------ */

export default function ListingDetail() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { user } = useAuth();
    const userId = user?.id ?? null;
    const { isOnline } = useConnectivity();

    const savedSet = useSavedSet(userId);
    const reportedSet = useReportedSet(userId);
    const saved = id ? savedSet.has(id) : false;
    const reported = id ? reportedSet.has(id) : false;

    const [listing, setListing] = useState<Listing | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [reporting, setReporting] = useState(false);
    const [fullscreenImage, setFullscreenImage] = useState<string | null>(null);
    const [activeImage, setActiveImage] = useState<string | null>(null);
    const [showReportDialog, setShowReportDialog] = useState(false);
    const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
    const [reportDetails, setReportDetails] = useState("");

    const mountedRef = useRef(true);
    const viewRecordedRef = useRef(false);

    useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
    }, []);

    useEffect(() => {
        if (userId) {
            hydrateSaved(userId).catch(() => { });
            hydrateReported(userId).catch(() => { });
        }
    }, [userId]);

    const ckey = useMemo(
        () => (userId && id ? cacheKey(userId, id) : ""),
        [userId, id]
    );

    /* ── Fetch listing: cache-first ── */
    useEffect(() => {
        if (!id) return;
        let cancelled = false;
        const cached = readCache(ckey);

        if (cached) {
            setListing(cached.listing);
            setActiveImage(
                cached.listing.image_urls?.length
                    ? cached.listing.image_urls[0]
                    : cached.listing.thumbnail_url
            );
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
                const { data, error } = await supabase
                    .from("market_listings")
                    .select(
                        "id,title,description,category,condition,price,negotiable,currency,thumbnail_url,image_urls,seller_name,seller_role,seller_phone,seller_avatar,status,is_featured,created_at,expires_at,views_count,saves_count,contact_clicks"
                    )
                    .eq("id", id)
                    .single();

                if (cancelled) return;

                if (error || !data) {
                    if (!cached) {
                        toast.error("Listing not found or expired.");
                        navigate("/market");
                    }
                    return;
                }

                const expired =
                    data.status !== "active" ||
                    (data.expires_at && new Date(data.expires_at) < new Date());
                if (expired) {
                    if (!cached) {
                        toast.error("This listing has expired or been removed.");
                        navigate("/market");
                    }
                    return;
                }

                setListing(data);
                setActiveImage(
                    data.image_urls?.length ? data.image_urls[0] : data.thumbnail_url
                );

                if (userId && ckey) writeCache(ckey, data);

                if (!viewRecordedRef.current) {
                    viewRecordedRef.current = true;
                    try {
                        await supabase.rpc("record_market_action", {
                            p_listing_id: id,
                            p_action: "view",
                        });
                    } catch (e: any) {
                        console.warn("[ListingDetail] view record failed:", e?.message);
                    }
                }
            } catch (err: any) {
                console.error("[ListingDetail] fetch failed:", err?.message);
                if (!cancelled && !cached) {
                    toast.error("Failed to load listing.");
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();

        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id, userId, ckey, isOnline]);

    /* ── Save: delegated to store, optimistic ── */
    const handleSave = useCallback(async () => {
        if (!listing || !userId || saving || saved) return;
        tap();
        setSaving(true);
        try {
            await toggleSave(userId, listing.id);
            toast.success("Saved to your wishlist");
        } catch {
            toast.error("Failed to save listing.");
        } finally {
            if (mountedRef.current) setSaving(false);
        }
    }, [listing, userId, saving, saved]);

    /* ── Contact ── */
    const handleContact = useCallback(async () => {
        if (!listing) return;
        if (!userId) { toast.error("Sign in to contact the seller"); return; }
        if (!listing.seller_phone) { toast.error("Seller has not provided a phone number."); return; }
        tap("success");

        const prevListing = listing;
        setListing({
            ...listing,
            contact_clicks: (listing.contact_clicks || 0) + 1,
        });

        try {
            const { error } = await supabase.rpc("record_market_action", {
                p_listing_id: listing.id,
                p_action: "contact",
            });
            if (error) throw error;
        } catch (err: any) {
            console.error("[ListingDetail] contact failed:", err?.message);
            setListing(prevListing);
            toast.error("Failed to register contact");
            return;
        }

        const phone = listing.seller_phone.replace(/\D/g, "");
        const message = encodeURIComponent(
            `Hi ${listing.seller_name}, I am interested in your "${listing.title}" listed on NursMartt. Could we discuss?`
        );
        window.open(`https://wa.me/${phone}?text=${message}`, "_blank");
    }, [listing, userId]);

    /* ── Report: delegated to store ── */
    const submitReport = useCallback(async () => {
        if (!listing || !userId) return;
        const finalReason = reportDetails.trim()
            ? `${reportReason}: ${reportDetails.trim()}`
            : reportReason;
        tap("warning");
        setReporting(true);
        try {
            await markReported(userId, listing.id, finalReason);
            toast.success("Report submitted");
            setShowReportDialog(false);
            setReportDetails("");
            setReportReason(REPORT_REASONS[0]);
        } catch {
            toast.error("Failed to report.");
        } finally {
            if (mountedRef.current) setReporting(false);
        }
    }, [listing, userId, reportReason, reportDetails]);

    const handleBack = useCallback(() => {
        tap();
        navigate("/market", { replace: true });
    }, [navigate]);

    if (loading || !listing) return <DetailSkeleton onBack={handleBack} />;

    const allImages =
        listing.image_urls && listing.image_urls.length > 0
            ? listing.image_urls
            : [listing.thumbnail_url].filter(Boolean);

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
                        {listing.title}
                    </h1>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate tabular-nums">
                        {listing.currency} {Number(listing.price).toLocaleString()}
                        {listing.negotiable && " · Negotiable"}
                    </p>
                </div>
                <button
                    onClick={handleSave}
                    disabled={saving || saved}
                    aria-label="Save listing"
                    className={`h-10 w-10 rounded-full flex items-center justify-center active:scale-[0.92] transition-transform shrink-0 ${saved ? "text-rose-600 dark:text-rose-400" : "text-slate-600 dark:text-slate-300"}`}
                    style={{ touchAction: "manipulation" }}
                >
                    <Heart className="h-5 w-5" fill={saved ? "currentColor" : "none"} strokeWidth={2.25} />
                </button>
            </header>

            <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
                <div className="w-full max-w-3xl mx-auto px-4 py-4 pb-24 space-y-3 safe-bottom">
                    <section className="rounded-2xl bg-white dark:bg-[#161b22] overflow-hidden">
                        <button
                            onClick={() => { tap(); setFullscreenImage(activeImage || listing.thumbnail_url); }}
                            className="relative w-full aspect-square bg-slate-100 dark:bg-white/[0.03] flex items-center justify-center"
                            style={{ touchAction: "manipulation" }}
                            aria-label="View full-size image"
                        >
                            <img
                                src={activeImage || listing.thumbnail_url}
                                alt={listing.title}
                                className="w-full h-full object-contain"
                                onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
                            />
                            {listing.is_featured && (
                                <span className="absolute top-3 left-3 bg-amber-500 text-white text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full">
                                    Featured
                                </span>
                            )}
                        </button>

                        {allImages.length > 1 && (
                            <div className="flex gap-1.5 p-2 overflow-x-auto no-scrollbar">
                                {allImages.map((url, idx) => {
                                    const active = activeImage === url;
                                    return (
                                        <button
                                            key={idx}
                                            onClick={() => { tap(); setActiveImage(url); }}
                                            className={`relative flex-shrink-0 h-14 w-14 rounded-lg overflow-hidden transition-all ${active ? "ring-2 ring-blue-600 dark:ring-blue-400" : "opacity-70"}`}
                                            style={{ touchAction: "manipulation" }}
                                            aria-label={`View image ${idx + 1}`}
                                        >
                                            <img
                                                src={url}
                                                className="w-full h-full object-cover"
                                                alt={`Image ${idx + 1}`}
                                                loading="lazy"
                                                decoding="async"
                                                onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
                                            />
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </section>

                    <section className="rounded-2xl bg-white dark:bg-[#161b22] p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 leading-none mb-1">
                                    {listing.category.replace(/_/g, " ")}
                                </p>
                                <h2 className="text-[16px] font-bold text-slate-900 dark:text-white leading-snug">
                                    {listing.title}
                                </h2>
                            </div>
                            <span className="shrink-0 text-[9px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 px-2 py-1 rounded-full">
                                {listing.condition.replace(/_/g, " ")}
                            </span>
                        </div>

                        <div className="flex items-baseline gap-2">
                            <span className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1">
                                    {listing.currency}
                                </span>
                                {Number(listing.price).toLocaleString()}
                            </span>
                            {listing.negotiable && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                                    <CheckCircle className="h-3 w-3" />
                                    Negotiable
                                </span>
                            )}
                        </div>

                        <button
                            onClick={handleContact}
                            className="w-full h-11 rounded-xl bg-emerald-600 text-white text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.97] transition-transform"
                            style={{ touchAction: "manipulation" }}
                        >
                            <Phone className="h-4 w-4" />
                            Contact seller
                        </button>

                        <div className="grid grid-cols-2 gap-2">
                            <button
                                onClick={handleSave}
                                disabled={saving || saved}
                                className={`h-10 rounded-xl text-[12px] font-bold flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform disabled:cursor-default ${saved ? "bg-rose-50 dark:bg-rose-400/10 text-rose-700 dark:text-rose-400" : "bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200"}`}
                                style={{ touchAction: "manipulation" }}
                            >
                                <Heart className="h-3.5 w-3.5" fill={saved ? "currentColor" : "none"} strokeWidth={2.25} />
                                {saving ? "Saving…" : saved ? "Saved" : "Save"}
                            </button>

                            <button
                                onClick={() => {
                                    if (!userId) { toast.error("Sign in to report a listing"); return; }
                                    tap();
                                    setShowReportDialog(true);
                                }}
                                disabled={reporting || reported}
                                className={`h-10 rounded-xl text-[12px] font-bold flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform disabled:cursor-default ${reported ? "bg-slate-100 dark:bg-white/[0.06] text-slate-400 dark:text-slate-500" : "bg-rose-50 dark:bg-rose-400/10 text-rose-700 dark:text-rose-400"}`}
                                style={{ touchAction: "manipulation" }}
                            >
                                <ShieldAlert className="h-3.5 w-3.5" />
                                {reporting ? "…" : reported ? "Reported" : "Report"}
                            </button>
                        </div>
                    </section>

                    <section className="rounded-2xl bg-white dark:bg-[#161b22] p-4 space-y-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Description
                        </p>
                        <p className="text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                            {listing.description}
                        </p>
                    </section>

                    <section className="rounded-2xl bg-white dark:bg-[#161b22] p-4 space-y-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Seller
                        </p>

                        <div className="flex items-center gap-3">
                            <UserAvatar
                                src={listing.seller_avatar}
                                name={listing.seller_name}
                                size="lg"
                            />
                            <div className="min-w-0">
                                <p className="text-[13px] font-bold text-slate-900 dark:text-white truncate">
                                    {listing.seller_name}
                                </p>
                                <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 truncate mt-0.5">
                                    {listing.seller_role}
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            <Info className="h-3 w-3" />
                            Verified student / nurse professional
                        </div>
                    </section>

                    <div className="pt-2 flex justify-center">
                        <TermsButton />
                    </div>
                </div>
            </main>

            {showReportDialog && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
                    onClick={() => !reporting && setShowReportDialog(false)}>
                    <div className="bg-white dark:bg-gray-900 rounded-xl max-w-md w-full p-5 shadow-2xl"
                        onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-rose-100 dark:bg-rose-400/10">
                                    <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                                </div>
                                <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">Report Listing</h3>
                            </div>
                            <button
                                onClick={() => !reporting && setShowReportDialog(false)}
                                className="p-1 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors"
                            >
                                <X className="w-5 h-5 text-gray-500" />
                            </button>
                        </div>
                        <div className="space-y-3">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                                    Reason *
                                </label>
                                <select
                                    value={reportReason}
                                    onChange={(e) => setReportReason(e.target.value)}
                                    className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-gray-100 border border-gray-200 dark:border-gray-700"
                                >
                                    {REPORT_REASONS.map((r) => (
                                        <option key={r} value={r}>{r}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                                    Details (optional)
                                </label>
                                <textarea
                                    value={reportDetails}
                                    onChange={(e) => setReportDetails(e.target.value)}
                                    rows={3}
                                    placeholder="Anything else we should know?"
                                    className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-gray-100 border border-gray-200 dark:border-gray-700 resize-none"
                                />
                            </div>
                        </div>
                        <div className="flex gap-2 mt-5">
                            <button
                                onClick={() => !reporting && setShowReportDialog(false)}
                                disabled={reporting}
                                className="flex-1 h-10 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-sm font-bold disabled:opacity-60"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={submitReport}
                                disabled={reporting}
                                className="flex-1 h-10 rounded-lg bg-rose-600 text-white text-sm font-bold disabled:opacity-60"
                            >
                                {reporting ? "Submitting…" : "Submit"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <CenteredModal
                open={!!fullscreenImage}
                onClose={() => setFullscreenImage(null)}
                hideHeader
                noScrollBody
                maxWidthClass="max-w-2xl"
                maxHeight="92dvh"
                className="bg-black dark:bg-black"
            >
                <div className="relative flex-1 flex items-center justify-center p-2">
                    <button
                        onClick={() => { tap(); setFullscreenImage(null); }}
                        aria-label="Close image"
                        className="absolute top-2 right-2 z-10 h-10 w-10 rounded-full bg-white/[0.12] text-white flex items-center justify-center active:scale-[0.92] transition-transform"
                        style={{ touchAction: "manipulation" }}
                    >
                        <X className="h-5 w-5" strokeWidth={2.5} />
                    </button>
                    {fullscreenImage && (
                        <img
                            src={fullscreenImage}
                            alt="Full size"
                            className="max-w-full max-h-[85dvh] object-contain rounded-lg"
                        />
                    )}
                </div>
            </CenteredModal>
        </div>
    );
}

function Header({
    onBack, title, subtitle,
}: {
    onBack: () => void;
    title: string;
    subtitle: string;
}) {
    return (
        <header className="shrink-0 flex items-center gap-2 px-2 h-14 bg-white dark:bg-[#0d1117] border-0 z-30 safe-top">
            <button
                onClick={onBack}
                aria-label="Back"
                className="h-10 w-10 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 active:bg-slate-100 dark:active:bg-white/5"
                style={{ touchAction: "manipulation" }}
            >
                <ChevronLeft className="h-5 w-5" strokeWidth={2.5} />
            </button>
            <div className="flex-1 min-w-0">
                <h1 className="text-base font-bold leading-tight truncate text-slate-900 dark:text-white">
                    {title}
                </h1>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate">
                    {subtitle}
                </p>
            </div>
        </header>
    );
}