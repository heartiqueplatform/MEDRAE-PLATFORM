// src/components/MicroCase/MicroCaseCard.tsx
import {
    Eye, HelpCircle, CheckCircle2, Lightbulb, Stethoscope, Hash,
    CloudOff, AlertTriangle,
} from "lucide-react";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useEffect, useRef, useState, useCallback, useMemo, memo } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useStableSession } from "@/hooks/useStableSession";
import { useConnectivity } from "@/context/ConnectivityContext";
import MicroCaseComments from "@/components/MicroCase/MicroCaseComments";

import type { MicroCaseCardType } from "./types";
import {
    readUserStateCache, writeUserStateCache, readLastCard, writeLastCard,
} from "./cache";
import {
    fetchUnseenCard, fetchUserStateForCard, recordViewOnce, withTimeout, RPC_TIMEOUT_MS,
} from "./api";
import {
    enqueueMutation, pendingCountForUser, onQueueChange,
    onMutationResult, setQueueUser,
} from "./mutationQueue";
import { MicroCaseSkeleton } from "./MicroCaseSkeleton";
import { MicroCaseFooter } from "./MicroCaseFooter";
import { MicroCaseReportModal, MicroCaseViewReportModal } from "./MicroCaseReportModal";

/* ── helpers ──────────────────────────────────────────────── */
const tapSound =
    typeof Audio !== "undefined" ? new Audio("/sounds/tap0.mp3") : null;

const useMobileDetect = () => {
    const [isMobile, setIsMobile] = useState(false);
    useEffect(() => {
        const check = () => setIsMobile(window.innerWidth < 768);
        check();
        window.addEventListener("resize", check);
        return () => window.removeEventListener("resize", check);
    }, []);
    return isMobile;
};

const SECTION_STYLES = {
    scenario: {
        bg: "bg-slate-50 dark:bg-[#161b22]",
        bar: "bg-slate-400 dark:bg-[#30363d]",
        label: "text-slate-700 dark:text-[#8b949e]",
        text: "text-slate-900 dark:text-[#e6edf3]",
    },
    question: {
        bg: "bg-blue-50 dark:bg-[#0d1c2e]",
        bar: "bg-blue-400 dark:bg-blue-700",
        label: "text-blue-700 dark:text-blue-400",
        text: "text-blue-950 dark:text-[#e6edf3]",
    },
    answer: {
        bg: "bg-emerald-50 dark:bg-[#0d2018]",
        bar: "bg-emerald-500 dark:bg-emerald-700",
        label: "text-emerald-700 dark:text-emerald-400",
        text: "text-emerald-950 dark:text-[#e6edf3]",
    },
    rationale: {
        bg: "bg-amber-50 dark:bg-[#241d0b]",
        bar: "bg-amber-500 dark:bg-amber-700",
        label: "text-amber-800 dark:text-amber-400",
        text: "text-amber-950 dark:text-[#e6edf3]",
    },
} as const;

function SectionBlock({
    style, icon, label, children, italic,
}: {
    style: typeof SECTION_STYLES[keyof typeof SECTION_STYLES];
    icon: React.ReactNode;
    label: string;
    children: React.ReactNode;
    italic?: boolean;
}) {
    return (
        <div className={`flex gap-2 p-3 rounded-xl ${style.bg}`}>
            <div className={`w-1 rounded-full shrink-0 ${style.bar}`} />
            <div className="flex-1 min-w-0">
                <div className={`flex items-center gap-2 mb-1.5 ${style.label}`}>
                    {icon}
                    <span className="text-[10px] uppercase tracking-widest font-bold">{label}</span>
                </div>
                <p className={`text-sm ${italic ? "italic" : ""} ${style.text} ${label === "Clinical Rationale" ? "leading-relaxed font-medium" : "font-bold"}`}>
                    {children}
                </p>
            </div>
        </div>
    );
}

export interface MicroCaseCardProps {
    cardId?: string;
    onLoaded?: (cardId: string) => void;
}

/* ── root ─────────────────────────────────────────────────── */
export const MicroCaseCard = memo(function MicroCaseCard({
    cardId,
    onLoaded,
}: MicroCaseCardProps = {}) {
    const { user, ready } = useStableSession();
    const isMobile = useMobileDetect();
    const { isOnline } = useConnectivity();

    const onLoadedRef = useRef(onLoaded);
    useEffect(() => { onLoadedRef.current = onLoaded; }, [onLoaded]);

    const [card, setCard] = useState<MicroCaseCardType | null>(null);
    const [liked, setLiked] = useState(false);
    const [saved, setSaved] = useState(false);
    const [reported, setReported] = useState(false);
    const [loading, setLoading] = useState(true);
    const [noCard, setNoCard] = useState<false | "offline" | "empty">(false);
    const [retryTick, setRetryTick] = useState(0);
    const [showReportDialog, setShowReportDialog] = useState(false);
    const [reportReason, setReportReason] = useState("");
    const [customReasonText, setCustomReasonText] = useState("");
    const [viewReportReason, setViewReportReason] = useState<{ show: boolean; reason: string }>({
        show: false, reason: "",
    });
    const [isSubmittingReport, setIsSubmittingReport] = useState(false);
    const [commentsOpen, setCommentsOpen] = useState(false);
    const [commentsCountState, setCommentsCountState] = useState(0);
    const [pendingSync, setPendingSync] = useState(0);
    const [syncError, setSyncError] = useState<string | null>(null);

    const isMountedRef = useRef(true);
    useEffect(() => {
        isMountedRef.current = true;
        return () => { isMountedRef.current = false; };
    }, []);

    const hasCardRef = useRef(false);
    useEffect(() => { hasCardRef.current = !!card; }, [card]);

    /* ── queue wiring ──────────────────────────────────────── */
    useEffect(() => {
        setQueueUser(user?.id ?? null);
        return () => setQueueUser(null);
    }, [user?.id]);

    useEffect(() => {
        if (!user?.id) { setPendingSync(0); return; }
        void pendingCountForUser(user.id).then(setPendingSync);
        const unsubPending = onQueueChange((n) => setPendingSync(n));
        const unsubResult = onMutationResult((m, result) => {
            if (result !== "rejected") return;
            if (m.userId !== user.id) return;

            if (m.kind === "like") {
                setLiked((cur) => {
                    const expectedAfterReject = m.op === "add" ? false : true;
                    if (cur === expectedAfterReject) return cur;
                    setCard((p) =>
                        p ? { ...p, likes_count: Math.max(0, p.likes_count + (m.op === "add" ? -1 : 1)) } : p
                    );
                    return expectedAfterReject;
                });
                setSyncError("Couldn't save your like — tap again");
            } else if (m.kind === "save") {
                setSaved((cur) => {
                    const expectedAfterReject = m.op === "add" ? false : true;
                    if (cur === expectedAfterReject) return cur;
                    setCard((p) =>
                        p ? { ...p, saves_count: Math.max(0, p.saves_count + (m.op === "add" ? -1 : 1)) } : p
                    );
                    return expectedAfterReject;
                });
                setSyncError("Couldn't save your bookmark — tap again");
            }
        });
        return () => { unsubPending(); unsubResult(); };
    }, [user?.id]);

    useEffect(() => {
        if (!syncError) return;
        const t = setTimeout(() => setSyncError(null), 4000);
        return () => clearTimeout(t);
    }, [syncError]);

    /* ── load card ─────────────────────────────────────────── */
    useEffect(() => {
        if (!ready) return;
        if (hasCardRef.current && !retryTick) return;

        // Offline: show last cached card if we have one, else the offline state.
        if (!isOnline) {
            if (!card) {
                const cached = user?.id ? readLastCard(user.id) : null;
                if (cached) {
                    setCard(cached);
                    setNoCard(false);
                    const cs = user?.id ? readUserStateCache(user.id, cached.id) : null;
                    setLiked(!!cs?.isLiked);
                    setSaved(!!cs?.isSaved);
                    setReported(!!cs?.isReported);
                } else {
                    setNoCard("offline");
                }
                setLoading(false);
            }
            return;
        }

        if (!user?.id) { setLoading(true); return; }

        let cancelled = false;

        const load = async () => {
            setLoading(true);
            setNoCard(false);
            const MAX_ATTEMPTS = 3;

            for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
                if (cancelled || !isMountedRef.current) return;

                if (!navigator.onLine) {
                    if (!cancelled && isMountedRef.current) {
                        // If we have a cached card, keep it — do not blank out.
                        if (!card) setNoCard("offline");
                        setLoading(false);
                    }
                    return;
                }

                try {
                    let picked: MicroCaseCardType | null = null;

                    if (cardId) {
                        const { data, error } = await withTimeout(
                            Promise.resolve(
                                supabase
                                    .from("micro_case_cards")
                                    .select("id, title, scenario, question, answer, explanation, related_unit, difficulty, tags, views_count, likes_count, saves_count, reports_count")
                                    .eq("id", cardId)
                                    .maybeSingle()
                            ),
                            RPC_TIMEOUT_MS
                        );
                        if (error) throw error;
                        picked = (data as MicroCaseCardType) ?? null;
                    } else {
                        const unseen = await fetchUnseenCard(user.id);
                        if (!unseen.ok) throw new Error("unseen fetch failed");
                        picked = unseen.card;
                    }

                    if (!picked) {
                        if (!cancelled && isMountedRef.current) {
                            setNoCard("empty");
                            setLoading(false);
                        }
                        return;
                    }

                    const state = await fetchUserStateForCard(user.id, picked.id);
                    if (cancelled || !isMountedRef.current) return;

                    setCard({ ...picked, views_count: picked.views_count + 1 });
                    setCommentsCountState((picked as any).comments_count ?? 0);
                    setLiked(state.isLiked);
                    setSaved(state.isSaved);
                    setReported(state.isReported);
                    setNoCard(false);
                    setLoading(false);
                    writeLastCard(user.id, picked);
                    onLoadedRef.current?.(picked.id);
                    recordViewOnce(user.id, picked.id);
                    return;
                } catch (err) {
                    console.warn(
                        `[MicroCase] Load attempt ${attempt}/${MAX_ATTEMPTS} failed:`,
                        err
                    );
                    if (attempt < MAX_ATTEMPTS) {
                        await new Promise((r) => setTimeout(r, attempt * 300));
                    }
                }
            }

            if (!cancelled && isMountedRef.current) {
                if (!card) setNoCard("offline");
                setLoading(false);
            }
        };

        load();
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ready, user?.id, cardId, retryTick, isOnline]);

    /* ── like / save / report — optimistic + queued ────────── */
    const handleLike = useCallback(async () => {
        if (!card || !user?.id) return;
        if (tapSound && !isMobile) tapSound.play().catch(() => { });
        setSyncError(null);

        const newLiked = !liked;
        if (!newLiked && card.likes_count <= 0) return;

        setLiked(newLiked);
        setCard((prev) =>
            prev ? { ...prev, likes_count: Math.max(0, prev.likes_count + (newLiked ? 1 : -1)) } : prev
        );
        writeUserStateCache(user.id, card.id, {
            isLiked: newLiked, isSaved: saved, isReported: reported, reportReason: null,
        });
        await enqueueMutation({
            userId: user.id, cardId: card.id, kind: "like", op: newLiked ? "add" : "remove",
        });
    }, [card, user?.id, liked, saved, reported, isMobile]);

    const handleSave = useCallback(async () => {
        if (!card || !user?.id) return;
        if (tapSound && !isMobile) tapSound.play().catch(() => { });
        setSyncError(null);

        const newSaved = !saved;
        if (!newSaved && card.saves_count <= 0) return;

        setSaved(newSaved);
        setCard((prev) =>
            prev ? { ...prev, saves_count: Math.max(0, prev.saves_count + (newSaved ? 1 : -1)) } : prev
        );
        writeUserStateCache(user.id, card.id, {
            isLiked: liked, isSaved: newSaved, isReported: reported, reportReason: null,
        });
        await enqueueMutation({
            userId: user.id, cardId: card.id, kind: "save", op: newSaved ? "add" : "remove",
        });
    }, [card, user?.id, saved, liked, reported, isMobile]);

    const submitReportWithReason = useCallback(async () => {
        if (!card || !user?.id || !reportReason.trim()) return;

        let finalReason = reportReason;
        if (customReasonText.trim()) {
            finalReason = `${reportReason}\n\nDetails: ${customReasonText.trim()}`;
        }

        setIsSubmittingReport(true);
        setReported(true);
        setCard((prev) => prev ? { ...prev, reports_count: prev.reports_count + 1 } : prev);

        try {
            writeUserStateCache(user.id, card.id, {
                isLiked: liked, isSaved: saved, isReported: true, reportReason: finalReason,
            });
            await enqueueMutation({
                userId: user.id, cardId: card.id, kind: "report", op: "add", reason: finalReason,
            });
        } finally {
            setShowReportDialog(false);
            setReportReason("");
            setCustomReasonText("");
            setIsSubmittingReport(false);
        }
    }, [card, user?.id, reportReason, customReasonText, liked, saved]);

    const handleReportClick = useCallback(() => {
        if (reported) {
            const cached = card && user?.id ? readUserStateCache(user.id, card.id) : null;
            const reason = cached?.reportReason || "You have already reported this case. Thank you.";
            setViewReportReason({ show: true, reason });
        } else {
            setShowReportDialog(true);
        }
    }, [reported, card, user?.id]);

    const tags = useMemo(() => card?.tags?.split(",").slice(0, 5) ?? [], [card?.tags]);

    /* ── early returns ─────────────────────────────────────── */
    if (loading) return <MicroCaseSkeleton />;

    if (noCard === "offline") {
        return (
            <Card className="mb-3 bg-white dark:bg-[#0d1117] rounded-2xl border-0">
                <CardContent className="py-6 flex flex-col items-center gap-3">
                    <p className="text-center text-gray-600 dark:text-[#8b949e] font-semibold text-sm">
                        {isOnline ? "Couldn't load this micro-case." : "You're offline — connect to load a new case."}
                    </p>
                    {isOnline && (
                        <button
                            onClick={() => {
                                setLoading(true);
                                setRetryTick((t) => t + 1);
                            }}
                            className="px-4 py-1.5 rounded-full bg-teal-500 text-white text-xs font-bold active:scale-95"
                        >
                            Try again
                        </button>
                    )}
                </CardContent>
            </Card>
        );
    }

    if (noCard === "empty") {
        return (
            <Card className="mb-3 bg-white dark:bg-[#0d1117] rounded-2xl border-0">
                <CardContent className="py-8">
                    <p className="text-center text-gray-600 dark:text-[#8b949e] font-semibold text-sm">
                        You're all caught up! Check back soon.
                    </p>
                </CardContent>
            </Card>
        );
    }

    if (!card) return null;

    /* ── render ────────────────────────────────────────────── */
    return (
        <>
            <Card className="mb-3 relative overflow-hidden border-0 bg-white dark:bg-[#0d1117] rounded-2xl">
                <div className="relative z-10 pt-3">
                    {/* Header */}
                    <div className="px-3 pb-2">
                        <div className="flex flex-col sm:flex-row items-start justify-between gap-2 mb-3">
                            <div className="flex items-center gap-3 w-full sm:w-auto">
                                <div className="p-2.5 bg-teal-500 text-white rounded-xl flex-shrink-0">
                                    <Stethoscope className="w-5 h-5 sm:w-6 sm:h-6" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <h2 className="text-[10px] uppercase tracking-[0.2em] text-teal-600 dark:text-teal-400 leading-none mb-1 font-bold">
                                        Micro Case Study
                                    </h2>
                                    <CardTitle className="text-base sm:text-lg font-extrabold text-gray-900 dark:text-[#e6edf3] break-words whitespace-normal">
                                        {card.title || "Clinical Scenario"}
                                    </CardTitle>
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-1.5 w-full sm:w-auto">
                                {card.related_unit && (
                                    <Badge className="bg-blue-100 text-blue-700 dark:bg-[#0d1c2e] dark:text-blue-300 border-none font-bold text-[10px] px-2 py-0.5 rounded-md">
                                        {card.related_unit}
                                    </Badge>
                                )}
                                {card.difficulty && (
                                    <Badge
                                        className={`text-[9px] uppercase border-none px-2 py-0.5 rounded-md font-bold ${card.difficulty.toLowerCase() === "hard"
                                            ? "bg-red-100 text-red-700 dark:bg-[#241012] dark:text-red-300"
                                            : card.difficulty.toLowerCase() === "medium"
                                                ? "bg-amber-100 text-amber-800 dark:bg-[#241d0b] dark:text-amber-300"
                                                : "bg-green-100 text-green-700 dark:bg-[#0d2018] dark:text-green-300"
                                            }`}
                                    >
                                        {card.difficulty}
                                    </Badge>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Sections */}
                    <CardContent className="px-3 pb-3 space-y-2.5">
                        <SectionBlock
                            style={SECTION_STYLES.scenario}
                            icon={<Eye className="w-3.5 h-3.5" />}
                            label="The Patient Situation"
                            italic
                        >
                            "{card.scenario}"
                        </SectionBlock>

                        <SectionBlock
                            style={SECTION_STYLES.question}
                            icon={<HelpCircle className="w-3.5 h-3.5" />}
                            label="Critical Question"
                        >
                            {card.question}
                        </SectionBlock>

                        <SectionBlock
                            style={SECTION_STYLES.answer}
                            icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                            label="Correct Response"
                        >
                            {card.answer}
                        </SectionBlock>

                        {card.explanation && (
                            <SectionBlock
                                style={SECTION_STYLES.rationale}
                                icon={<Lightbulb className="w-3.5 h-3.5" />}
                                label="Clinical Rationale"
                            >
                                {card.explanation}
                            </SectionBlock>
                        )}

                        {tags.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                                {tags.map((tag) => (
                                    <div
                                        key={tag}
                                        className="flex items-center gap-1 text-[9px] font-bold text-slate-600 dark:text-[#8b949e] bg-slate-100 dark:bg-[#161b22] px-2 py-1 rounded-full uppercase tracking-tight"
                                    >
                                        <Hash className="w-2.5 h-2.5" />
                                        {tag.trim()}
                                    </div>
                                ))}
                            </div>
                        )}

                        {pendingSync > 0 && (
                            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                                <CloudOff className="w-3 h-3" />
                                Syncing {pendingSync}
                            </div>
                        )}

                        {syncError && (
                            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-400/10 text-rose-700 dark:text-rose-300 text-[11px] font-bold">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                <span className="flex-1">{syncError}</span>
                            </div>
                        )}

                        <MicroCaseFooter
                            views={card.views_count}
                            likes={card.likes_count}
                            saves={card.saves_count}
                            reports={card.reports_count}
                            liked={liked}
                            saved={saved}
                            reported={reported}
                            onLike={handleLike}
                            onSave={handleSave}
                            onReport={handleReportClick}
                        />

                        <MicroCaseComments
                            cardId={card.id}
                            user={user}
                            commentsCount={commentsCountState}
                            onCountChange={setCommentsCountState}
                            open={commentsOpen}
                            onToggleOpen={() => setCommentsOpen((v) => !v)}
                        />
                    </CardContent>
                </div>
            </Card>

            <MicroCaseReportModal
                open={showReportDialog}
                reason={reportReason}
                customText={customReasonText}
                submitting={isSubmittingReport}
                onReasonChange={setReportReason}
                onCustomTextChange={setCustomReasonText}
                onCancel={() => {
                    setShowReportDialog(false);
                    setCustomReasonText("");
                    setReportReason("");
                }}
                onSubmit={submitReportWithReason}
            />

            <MicroCaseViewReportModal
                show={viewReportReason.show}
                reason={viewReportReason.reason}
                onClose={() => setViewReportReason({ show: false, reason: "" })}
            />
        </>
    );
});

export default MicroCaseCard;