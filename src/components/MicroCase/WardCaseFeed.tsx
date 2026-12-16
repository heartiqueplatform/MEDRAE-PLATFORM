import { useEffect, useRef, useState, useCallback, memo } from "react";
import {
    Plus,
    Loader2,
    Stethoscope,
    FileText,
    MessageSquareQuote,
    ArrowRight,
    RefreshCw,
    WifiOff,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import WardCaseCard from "./WardCaseCard";
import WardCaseComposer from "./WardCaseComposer";
import { WardCase, TemplateId } from "./wardCaseTypes";
import HeroLottie from "@/components/HeroLottie";
import { playSound } from "@/lib/soundManager";
import { haptic } from "@/lib/haptics";

interface Props {
    user: any;
}

const PAGE_SIZE = 8;
const SKELETON_COUNT = 3;

const FEED_CACHE_PREFIX = "ward_cases_feed_v1_";
const FEED_TTL_MS = 60 * 1000;
const CACHE_WRITE_DEBOUNCE_MS = 400;

function feedCacheKey(userId: string | null): string {
    return `${FEED_CACHE_PREFIX}${userId ?? "anon"}`;
}

interface FeedCacheEnvelope {
    cases: WardCase[];
    ts: number;
}

function readFeedCache(userId: string | null): FeedCacheEnvelope | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(feedCacheKey(userId));
        if (!raw) return null;
        const parsed = JSON.parse(raw) as FeedCacheEnvelope;
        if (!parsed || typeof parsed !== "object") return null;
        if (!Array.isArray(parsed.cases)) return null;
        if (typeof parsed.ts !== "number") return null;
        return parsed;
    } catch {
        return null;
    }
}

function writeFeedCache(userId: string | null, cases: WardCase[]) {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(
            feedCacheKey(userId),
            JSON.stringify({ cases, ts: Date.now() })
        );
    } catch { /* quota */ }
}

function isFresh(ts: number): boolean {
    return Date.now() - ts < FEED_TTL_MS;
}

function isOffline(): boolean {
    return typeof navigator !== "undefined" && navigator.onLine === false;
}

const tap = () => {
    try { playSound("ui-tap"); } catch { /* ignore */ }
    try { haptic(12); } catch { /* ignore */ }
};

/* ═══════════════════════════════════════════════════════════════ */
/* SKELETON CARD                                                   */
/* ═══════════════════════════════════════════════════════════════ */
const WardCaseSkeleton = memo(function WardCaseSkeleton() {
    return (
        <div className="mb-2 bg-white dark:bg-[#161b22] rounded-2xl overflow-hidden animate-pulse">
            <div className="flex items-center gap-2.5 px-3 pt-3 pb-2">
                <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/[0.06]" />
                <div className="flex-1 space-y-1.5">
                    <div className="h-2.5 w-24 rounded-full bg-slate-100 dark:bg-white/[0.06]" />
                    <div className="h-2 w-32 rounded-full bg-slate-100 dark:bg-white/[0.06]" />
                </div>
            </div>
            <div className="px-3 pb-2 space-y-1.5">
                <div className="h-4 w-3/4 rounded-md bg-slate-100 dark:bg-white/[0.06]" />
                <div className="flex gap-1.5">
                    <div className="h-4 w-16 rounded-md bg-slate-100 dark:bg-white/[0.06]" />
                    <div className="h-4 w-12 rounded-md bg-slate-100 dark:bg-white/[0.06]" />
                </div>
            </div>
            <div className="px-3 pb-2 space-y-2">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] space-y-1.5">
                    <div className="h-2 w-20 rounded bg-slate-100 dark:bg-white/[0.06]" />
                    <div className="h-3 w-full rounded bg-slate-100 dark:bg-white/[0.06]" />
                    <div className="h-3 w-5/6 rounded bg-slate-100 dark:bg-white/[0.06]" />
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] space-y-1.5">
                    <div className="h-2 w-16 rounded bg-slate-100 dark:bg-white/[0.06]" />
                    <div className="h-3 w-full rounded bg-slate-100 dark:bg-white/[0.06]" />
                </div>
            </div>
            <div className="px-3 py-2 flex items-center gap-1.5 border-t border-slate-100 dark:border-white/[0.04]">
                <div className="h-8 w-14 rounded-full bg-slate-100 dark:bg-white/[0.06]" />
                <div className="h-8 w-14 rounded-full bg-slate-100 dark:bg-white/[0.06]" />
                <div className="h-8 w-14 rounded-full bg-slate-100 dark:bg-white/[0.06]" />
            </div>
        </div>
    );
});

/* ═══════════════════════════════════════════════════════════════ */
/* EMPTY STATE                                                     */
/* ═══════════════════════════════════════════════════════════════ */
const EmptyState = memo(function EmptyState({
    onCompose,
    offline,
    onRetry,
}: {
    onCompose: () => void;
    offline?: boolean;
    onRetry?: () => void;
}) {
    if (offline) {
        return (
            <div className="w-full flex flex-col items-center text-center px-3 pt-8 pb-6">
                <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4 bg-amber-50 dark:bg-amber-400/10">
                    <WifiOff className="w-6 h-6 text-amber-600 dark:text-amber-400" strokeWidth={2.2} />
                </div>
                <h2 className="text-[16px] font-bold text-slate-900 dark:text-white leading-tight">
                    You&apos;re offline
                </h2>
                <p className="mt-1 text-[12px] text-slate-500 dark:text-slate-400 leading-relaxed max-w-[320px]">
                    Cases need a connection the first time. Once loaded, they stay available.
                </p>
                {onRetry && (
                    <button
                        onClick={onRetry}
                        className="mt-4 h-10 px-5 rounded-xl bg-blue-600 text-white text-[13px] font-bold flex items-center gap-2 active:scale-[0.98] transition-transform"
                        style={{ touchAction: "manipulation" }}
                    >
                        <RefreshCw className="w-3.5 h-3.5" strokeWidth={2.4} />
                        Try again
                    </button>
                )}
            </div>
        );
    }

    const templates = [
        {
            icon: Stethoscope,
            title: "Ward Case",
            desc: "Real patient scenarios — vitals, decisions, rationale.",
            accent: "bg-teal-600",
        },
        {
            icon: FileText,
            title: "Exam MCQ",
            desc: "Test clinical knowledge with structured questions.",
            accent: "bg-blue-600",
        },
        {
            icon: MessageSquareQuote,
            title: "Reflection",
            desc: "Turn a learning moment into a lesson for others.",
            accent: "bg-violet-600",
        },
    ];

    return (
        <div className="w-full flex flex-col items-center text-center px-3 pt-3 pb-2">
            <div className="w-full max-w-[160px] mx-auto">
                <HeroLottie />
            </div>

            <h2 className="mt-2 text-[16px] font-bold text-slate-900 dark:text-white leading-tight">
                Your ward, your wisdom.
            </h2>

            <p className="mt-1 text-[12px] text-slate-500 dark:text-slate-400 leading-relaxed max-w-[340px] mx-auto">
                Share a clinical moment — a patient you learned from, a
                decision that taught you something. Others learn from you.
            </p>

            <div className="w-full max-w-[420px] mt-4 space-y-1.5">
                {templates.map((t) => {
                    const Icon = t.icon;
                    return (
                        <div
                            key={t.title}
                            className="flex items-center gap-2.5
                                       bg-slate-50 dark:bg-[#161b22]
                                       rounded-xl px-2.5 py-2 text-left"
                        >
                            <div
                                className={`${t.accent} h-8 w-8 rounded-lg
                                            flex items-center justify-center
                                            text-white shrink-0`}
                            >
                                <Icon size={15} />
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-[12px] font-bold text-slate-900 dark:text-white leading-tight">
                                    {t.title}
                                </p>
                                <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug truncate">
                                    {t.desc}
                                </p>
                            </div>
                        </div>
                    );
                })}
            </div>

            <button
                onClick={() => {
                    tap();
                    onCompose();
                }}
                className="mt-3 w-full max-w-[360px] h-11 rounded-xl
                           text-sm font-bold text-white
                           bg-blue-600
                           flex items-center justify-center gap-2
                           active:scale-[0.97] transition-transform"
                style={{ touchAction: "manipulation" }}
            >
                Share your first case
                <ArrowRight size={15} />
            </button>

            <p className="mt-2 text-[10px] text-slate-500 dark:text-slate-400">
                Takes less than 2 minutes · Structured format · Instant feedback
            </p>
        </div>
    );
});

/* ═══════════════════════════════════════════════════════════════ */
/* MAIN FEED                                                       */
/* ═══════════════════════════════════════════════════════════════ */
export default memo(function WardCaseFeed({ user }: Props) {
    const userId = user?.id ?? null;

    // ── Cache-first initializer ──
    const [cases, setCases] = useState<WardCase[]>(() => {
        if (typeof window === "undefined") return [];
        const cached = readFeedCache(userId);
        return cached?.cases ?? [];
    });
    const [loading, setLoading] = useState(() => {
        if (typeof window === "undefined") return true;
        return !readFeedCache(userId);
    });
    const [hasMore, setHasMore] = useState(true);
    const [offset, setOffset] = useState(0);
    const [composerOpen, setComposerOpen] = useState(false);
    const [offlineEmpty, setOfflineEmpty] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    const sentinelRef = useRef<HTMLDivElement>(null);
    const loadingRef = useRef(false);
    const exhaustedRef = useRef(false);
    const abortRef = useRef<AbortController | null>(null);
    const mountedRef = useRef(true);

    // Refs mirror state for stable callbacks.
    const casesRef = useRef(cases);
    useEffect(() => { casesRef.current = cases; }, [cases]);
    const offsetRef = useRef(offset);
    useEffect(() => { offsetRef.current = offset; }, [offset]);
    const hasMoreRef = useRef(hasMore);
    useEffect(() => { hasMoreRef.current = hasMore; }, [hasMore]);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            abortRef.current?.abort();
        };
    }, []);

    // ── Debounced cache persistence ──
    const persistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => {
        if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
        persistTimerRef.current = setTimeout(() => {
            if (casesRef.current.length > 0) {
                writeFeedCache(userId, casesRef.current);
            }
        }, CACHE_WRITE_DEBOUNCE_MS);
        return () => {
            if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
        };
    }, [cases, userId]);

    // ── Fetch a page ──
    const fetchPage = useCallback(
        async (pageOffset: number, opts?: { silent?: boolean }) => {
            const silent = opts?.silent ?? false;

            if (loadingRef.current) return;
            if (pageOffset > 0 && exhaustedRef.current) return;

            if (isOffline()) {
                if (mountedRef.current) {
                    setLoading(false);
                    setRefreshing(false);
                    if (casesRef.current.length === 0) setOfflineEmpty(true);
                }
                return;
            }

            loadingRef.current = true;
            if (!silent && pageOffset === 0) setLoading(true);
            if (pageOffset === 0 && silent) setRefreshing(true);

            // Only supersede another page-0 request. Never abort load-more.
            if (pageOffset === 0) {
                abortRef.current?.abort();
                abortRef.current = new AbortController();
            }
            const controller = abortRef.current;

            try {
                const { data, error } = await supabase.rpc("get_ward_cases_feed", {
                    p_limit: PAGE_SIZE,
                    p_offset: pageOffset,
                });
                if (controller?.signal.aborted) return;
                if (error) throw error;

                const rows = (data ?? []) as any[];
                const mapped: WardCase[] = rows.map((r) => ({
                    ...r,
                    template: r.template as TemplateId,
                    tags: r.tags ?? [],
                    author_name: r.author_name ?? "Member",
                }));

                if (!mountedRef.current) return;

                if (pageOffset === 0) {
                    setCases(mapped);
                    setOfflineEmpty(false);
                    if (mapped.length < PAGE_SIZE) {
                        setHasMore(false);
                        exhaustedRef.current = true;
                    } else {
                        setHasMore(true);
                        exhaustedRef.current = false;
                        setOffset(mapped.length);
                    }
                } else {
                    setCases((prev) => [...prev, ...mapped]);
                    if (mapped.length < PAGE_SIZE) {
                        setHasMore(false);
                        exhaustedRef.current = true;
                    } else {
                        setOffset(pageOffset + mapped.length);
                    }
                }
            } catch (err) {
                if (!isOffline()) {
                    console.warn("[WardCaseFeed] fetch failed:", err);
                }
            } finally {
                loadingRef.current = false;
                if (mountedRef.current) {
                    setLoading(false);
                    setRefreshing(false);
                }
            }
        },
        []
    );

    // ── Initial load + background refresh on mount ──
    useEffect(() => {
        const cached = readFeedCache(userId);
        const fresh = cached ? isFresh(cached.ts) : false;

        if (cached?.cases?.length) {
            if (!fresh) {
                fetchPage(0, { silent: true });
            } else {
                if (cached.cases.length >= PAGE_SIZE) {
                    setOffset(cached.cases.length);
                    setHasMore(true);
                    exhaustedRef.current = false;
                } else {
                    setHasMore(false);
                    exhaustedRef.current = true;
                }
            }
        } else {
            fetchPage(0);
        }
    }, [userId, fetchPage]);

    // ── Refresh on focus / visibility ──
    useEffect(() => {
        const maybeRefresh = () => {
            if (document.hidden) return;
            const cached = readFeedCache(userId);
            const fresh = cached ? isFresh(cached.ts) : false;
            if (fresh) return;
            if (isOffline()) return;
            fetchPage(0, { silent: true });
        };
        window.addEventListener("focus", maybeRefresh);
        document.addEventListener("visibilitychange", maybeRefresh);
        return () => {
            window.removeEventListener("focus", maybeRefresh);
            document.removeEventListener("visibilitychange", maybeRefresh);
        };
    }, [userId, fetchPage]);

    // ── Refresh on reconnect ──
    useEffect(() => {
        const onOnline = () => {
            // Clear offline-empty flag now that we're back.
            if (mountedRef.current) setOfflineEmpty(false);

            const cached = readFeedCache(userId);
            const fresh = cached ? isFresh(cached.ts) : false;
            if (!fresh) {
                fetchPage(0, { silent: cached?.cases?.length ? true : false });
            }
        };
        window.addEventListener("online", onOnline);
        return () => window.removeEventListener("online", onOnline);
    }, [userId, fetchPage]);

    // ── Infinite scroll (stable observer — no recreation on page load) ──
    useEffect(() => {
        const node = sentinelRef.current;
        if (!node) return;

        const obs = new IntersectionObserver(
            (entries) => {
                if (
                    entries[0].isIntersecting &&
                    hasMoreRef.current &&
                    !loadingRef.current &&
                    !exhaustedRef.current
                ) {
                    fetchPage(offsetRef.current);
                }
            },
            { rootMargin: "800px 0px", threshold: 0 }
        );
        obs.observe(node);
        return () => obs.disconnect();
    }, [fetchPage]);

    const handleManualRefresh = useCallback(() => {
        if (isOffline()) return;
        fetchPage(0, { silent: true });
    }, [fetchPage]);

    const handlePosted = useCallback(() => {
        exhaustedRef.current = false;
        setCases([]);
        setHasMore(true);
        setOffset(0);
        setOfflineEmpty(false);
        try {
            localStorage.removeItem(feedCacheKey(userId));
        } catch { /* quota */ }
        fetchPage(0);
    }, [userId, fetchPage]);

    const handleDeleted = useCallback((id: string) => {
        setCases((prev) => {
            const next = prev.filter((c) => c.id !== id);
            // Update cache immediately so remount doesn't flash the deleted card.
            if (userId) writeFeedCache(userId, next);
            return next;
        });
    }, [userId]);

    const showSkeletons = loading && cases.length === 0 && !offlineEmpty;
    const showOfflineEmpty = offlineEmpty && cases.length === 0;
    const showEmpty = !loading && !offlineEmpty && cases.length === 0;

    return (
        <div className="w-full max-w-4xl mx-auto px-2 pt-2 pb-24 relative">
            {/* Intro */}
            <div className="mb-3 px-1 flex items-start justify-between gap-2">
                <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        Community cases
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Share your clinical moments. Learn from each other.
                    </p>
                </div>
                <button
                    onClick={handleManualRefresh}
                    disabled={refreshing || isOffline()}
                    className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-[#161b22] disabled:opacity-40 transition"
                    aria-label="Refresh feed"
                >
                    <RefreshCw
                        size={15}
                        className={`text-slate-500 dark:text-slate-400 ${refreshing ? "animate-spin" : ""}`}
                    />
                </button>
            </div>

            {/* Skeletons */}
            {showSkeletons &&
                Array.from({ length: SKELETON_COUNT }).map((_, i) => (
                    <WardCaseSkeleton key={i} />
                ))}

            {/* Offline empty */}
            {showOfflineEmpty && (
                <EmptyState
                    onCompose={() => setComposerOpen(true)}
                    offline
                    onRetry={handleManualRefresh}
                />
            )}

            {/* Empty */}
            {showEmpty && <EmptyState onCompose={() => setComposerOpen(true)} />}

            {/* Feed */}
            {cases.map((c) => (
                <div key={c.id} className="mb-2">
                    <WardCaseCard
                        wardCase={c}
                        currentUser={user}
                        onDeleted={handleDeleted}
                    />
                </div>
            ))}

            {/* Sentinel */}
            {hasMore && !exhaustedRef.current && (
                <div ref={sentinelRef} className="h-16" />
            )}

            {/* Pagination spinner */}
            {loading && cases.length > 0 && (
                <div className="py-4 flex items-center justify-center gap-2">
                    <Loader2
                        size={14}
                        className="animate-spin text-slate-400 dark:text-slate-500"
                    />
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Loading more cases…
                    </span>
                </div>
            )}

            {/* End cap */}
            {!hasMore && cases.length > 0 && (
                <div className="py-6 text-center">
                    <p className="text-[12px] font-bold text-slate-700 dark:text-slate-300">
                        You've seen every case for now
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Come back later for fresh clinical moments.
                    </p>
                </div>
            )}

            {/* FAB */}
            <button
                onClick={() => {
                    tap();
                    setComposerOpen(true);
                }}
                className="fixed bottom-24 right-4 md:bottom-8 md:right-8 z-40
                           h-14 w-14 rounded-full
                           bg-blue-600 text-white
                           flex items-center justify-center
                           active:scale-[0.92] transition-transform"
                aria-label="Post a case"
                style={{
                    touchAction: "manipulation",
                    boxShadow: "0 8px 24px rgba(37,99,235,0.35)",
                }}
            >
                <Plus size={22} strokeWidth={2.5} />
            </button>

            {/* Composer */}
            <WardCaseComposer
                open={composerOpen}
                onClose={() => setComposerOpen(false)}
                user={user}
                onPosted={handlePosted}
            />
        </div>
    );
});