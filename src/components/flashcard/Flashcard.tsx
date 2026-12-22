// src/components/flashcard/Flashcard.tsx
import { useEffect, useState, useRef, useCallback, useMemo, memo } from "react";
import {
    Activity, ImageIcon, Brain, Hash, Sparkles,
    Stethoscope, Pill, Baby, HeartPulse, Leaf, ShieldCheck, Calculator,
    CloudOff, RefreshCw, AlertTriangle,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/context/AuthProvider";
import { getCardTheme } from "@/lib/flashcardThemes";
import { useConnectivity } from "@/context/ConnectivityContext";
import OfflineLottie from "@/components/OfflineLottie";

import type { FlashcardType } from "./types";
import { readCache, writeCache, isFresh } from "./cache";
import { pickFlashcard, recordViewOnce } from "./api";
import {
    enqueueMutation, pendingCountForUser, onQueueChange,
    onMutationResult, setQueueUser,
} from "./mutationQueue";
import { FlashcardFooter } from "./FlashcardFooter";
import { FlashcardSkeleton } from "./FlashcardSkeleton";
import { ReportModal, ViewReportModal } from "./ReportModal";

/* ── small helpers ─────────────────────────────────────────── */
function useMobileDetect() {
    const [isMobile, setIsMobile] = useState(false);
    useEffect(() => {
        const check = () => setIsMobile(window.innerWidth < 768);
        check();
        window.addEventListener("resize", check);
        return () => window.removeEventListener("resize", check);
    }, []);
    return isMobile;
}

function useDarkMode() {
    const [isDark, setIsDark] = useState(false);
    useEffect(() => {
        if (typeof window === "undefined") return;
        const check = () =>
            setIsDark(document.documentElement.classList.contains("dark"));
        check();
        const observer = new MutationObserver(check);
        observer.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ["class"],
        });
        return () => observer.disconnect();
    }, []);
    return isDark;
}

function getUnitIcon(relatedUnit?: string | null) {
    const u = (relatedUnit || "").toLowerCase();
    if (u.includes("pharm") || u.includes("drug")) return Pill;
    if (u.includes("pediatric")) return Baby;
    if (u.includes("obstetric") || u.includes("maternal") || u.includes("newborn")) return HeartPulse;
    if (u.includes("psych")) return Brain;
    if (u.includes("endocrine")) return Activity;
    if (u.includes("respir")) return Leaf;
    if (u.includes("cardio")) return HeartPulse;
    if (u.includes("leader") || u.includes("delegat")) return ShieldCheck;
    if (u.includes("communit") || u.includes("kenya")) return Leaf;
    if (u.includes("calc") || u.includes("dosage")) return Calculator;
    if (u.includes("neurol")) return Brain;
    if (u.includes("renal") || u.includes("nephro") || u.includes("kidney")) return Activity;
    if (u.includes("emergency") || u.includes("trauma")) return ShieldCheck;
    if (u.includes("hematol") || u.includes("blood")) return Activity;
    if (u.includes("medical-surgical") || u.includes("med-surg") || u.includes("medsurg")) return Stethoscope;
    return Stethoscope;
}

/* ── root ──────────────────────────────────────────────────── */
export const Flashcard = memo(function Flashcard({ cardId }: { cardId?: string }) {
    const [card, setCard] = useState<FlashcardType | null>(null);
    const [saved, setSaved] = useState(false);
    const [liked, setLiked] = useState(false);
    const [reported, setReported] = useState(false);
    const [loading, setLoading] = useState(true);
    const [noCard, setNoCard] = useState(false);
    const [showReportDialog, setShowReportDialog] = useState(false);
    const [reportReason, setReportReason] = useState("");
    const [customReasonText, setCustomReasonText] = useState("");
    const [viewReportReason, setViewReportReason] = useState<{ show: boolean; reason: string }>({
        show: false, reason: "",
    });
    const [isSubmittingReport, setIsSubmittingReport] = useState(false);
    const [imageFailed, setImageFailed] = useState(false);
    const [pendingSync, setPendingSync] = useState(0);
    const [syncing, setSyncing] = useState(false);
    const [syncError, setSyncError] = useState<string | null>(null);

    const { user } = useAuth();
    const userId = user?.id;
    const isMobile = useMobileDetect();
    const isDark = useDarkMode();
    const { isOnline } = useConnectivity();

    const tapSound = useMemo(
        () => (typeof Audio !== "undefined" ? new Audio("/sounds/tap0.mp3") : null),
        []
    );
    const lastTapRef = useRef(0);
    const playTap = useCallback(() => {
        if (!tapSound || isMobile) return;
        const now = Date.now();
        if (now - lastTapRef.current < 120) return;
        lastTapRef.current = now;
        tapSound.currentTime = 0;
        tapSound.play().catch(() => { });
    }, [tapSound, isMobile]);

    /* theme */
    const theme = useMemo(() => getCardTheme(card?.related_unit), [card?.related_unit]);
    const UnitIcon = useMemo(() => getUnitIcon(card?.related_unit), [card?.related_unit]);
    const inkColor = isDark ? theme.inkDark : theme.ink;
    const chipBgColor = isDark ? theme.chipBgDark : theme.chipBg;
    const tipBgColor = isDark ? theme.tipBgDark : theme.tipBg;
    const tipTextColor = isDark ? theme.tipTextDark : theme.tipText;

    /* ── queue wiring ──────────────────────────────────────── */
    useEffect(() => {
        setQueueUser(userId ?? null);
        return () => setQueueUser(null);
    }, [userId]);

    useEffect(() => {
        if (!userId) { setPendingSync(0); return; }
        void pendingCountForUser(userId).then(setPendingSync);
        const unsubPending = onQueueChange((n) => setPendingSync(n));
        const unsubResult = onMutationResult((m, result) => {
            if (result !== "rejected") return;
            if (m.userId !== userId) return;

            // Only roll back like/save — report stays shown (already a report).
            if (m.kind === "like") {
                setLiked((cur) => {
                    // Only flip back if the current UI state still matches what
                    // the server rejected. If user toggled again, leave it.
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

        return () => {
            unsubPending();
            unsubResult();
        };
    }, [userId]);

    /* auto-dismiss the inline error after a few seconds */
    useEffect(() => {
        if (!syncError) return;
        const t = setTimeout(() => setSyncError(null), 4000);
        return () => clearTimeout(t);
    }, [syncError]);

    /* ── load card ─────────────────────────────────────────── */
    useEffect(() => {
        if (!userId) { setLoading(false); return; }
        let cancelled = false;

        const cached = readCache(userId, cardId);

        if (cached) {
            setCard(cached.data);
            setLiked(!!cached.data.is_liked);
            setSaved(!!cached.data.is_saved);
            setReported(!!cached.data.is_reported);
            setImageFailed(false);
            setNoCard(false);
            setLoading(false);
        } else {
            setLoading(true);
        }

        const canSkipNetwork = !!cardId && isFresh(cached);

        if (canSkipNetwork) return () => { cancelled = true; };

        if (!isOnline) {
            if (!cached) { setLoading(false); setNoCard(true); }
            return () => { cancelled = true; };
        }

        const load = async () => {
            setSyncing(true);
            try {
                const picked = await pickFlashcard(userId, cardId);
                if (cancelled) return;
                if (!picked) {
                    if (!cached) { setNoCard(true); setLoading(false); }
                    return;
                }
                setCard({
                    ...picked,
                    views_count: picked.views_count + (cached ? 0 : 1),
                });
                setLiked(!!picked.is_liked);
                setSaved(!!picked.is_saved);
                setReported(!!picked.is_reported);
                setImageFailed(false);
                setNoCard(false);
                writeCache(userId, cardId, picked);
                recordViewOnce(userId, picked.id);
            } catch {
                if (!cancelled && !cached) setNoCard(true);
            } finally {
                if (!cancelled) { setLoading(false); setSyncing(false); }
            }
        };
        void load();
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId, cardId, isOnline]);

    /* ── like / save / report — optimistic + queued ────────── */
    const handleLike = useCallback(async () => {
        if (!card || !userId) return;
        playTap();
        setSyncError(null);
        const next = !liked;
        if (!next && card.likes_count <= 0) return;
        setLiked(next);
        setCard((p) => p ? { ...p, likes_count: Math.max(0, p.likes_count + (next ? 1 : -1)) } : p);
        await enqueueMutation({
            userId, cardId: card.id, kind: "like", op: next ? "add" : "remove",
        });
    }, [card, userId, liked, playTap]);

    const handleSave = useCallback(async () => {
        if (!card || !userId) return;
        playTap();
        setSyncError(null);
        const next = !saved;
        if (!next && card.saves_count <= 0) return;
        setSaved(next);
        setCard((p) => p ? { ...p, saves_count: Math.max(0, p.saves_count + (next ? 1 : -1)) } : p);
        await enqueueMutation({
            userId, cardId: card.id, kind: "save", op: next ? "add" : "remove",
        });
    }, [card, userId, saved, playTap]);

    const submitReportWithReason = useCallback(async () => {
        if (!card || !userId || !reportReason.trim()) return;
        let finalReason = reportReason;
        if (customReasonText.trim()) finalReason = `${reportReason}\n\nDetails: ${customReasonText.trim()}`;
        setIsSubmittingReport(true);
        setReported(true);
        setCard((p) => p ? { ...p, reports_count: p.reports_count + 1 } : p);
        try {
            await enqueueMutation({
                userId, cardId: card.id, kind: "report", op: "add", reason: finalReason,
            });
        } finally {
            setShowReportDialog(false);
            setReportReason("");
            setCustomReasonText("");
            setIsSubmittingReport(false);
        }
    }, [card, userId, reportReason, customReasonText]);

    const fetchAndViewReportReason = useCallback(async () => {
        if (!userId || !card) return;
        if (!isOnline) {
            setViewReportReason({ show: true, reason: "You're offline — connect to view your report." });
            return;
        }
        try {
            const { data, error } = await supabase
                .from("flashcard_reports")
                .select("reason")
                .eq("user_id", userId)
                .eq("card_id", card.id)
                .maybeSingle();
            if (!error && data?.reason) {
                setViewReportReason({ show: true, reason: data.reason });
            } else {
                setViewReportReason({ show: true, reason: "No reason provided" });
            }
        } catch {
            setViewReportReason({ show: true, reason: "Could not load report reason." });
        }
    }, [userId, card, isOnline]);

    /* ── rich text ─────────────────────────────────────────── */
    const renderStyledText = useCallback((rawText: string) => {
        const cleanText = rawText.replace(/\\n/g, "\n");
        const lines = cleanText.split("\n").filter((l) => l.trim() !== "" || l.length > 0);

        const chip = (label: string) => (
            <span
                className="text-[10px] uppercase tracking-[0.2em] px-2.5 py-1 rounded-md"
                style={{ background: chipBgColor, color: isDark ? theme.accent : theme.primary }}
            >
                {label}
            </span>
        );

        return lines.map((line, index) => {
            const trimmedLine = line.trim();
            const lowerLine = trimmedLine.toLowerCase();

            if (lowerLine.startsWith("pathophysiology:") || lowerLine.startsWith("mechanism:")) {
                return (
                    <div key={index} className="mt-5 mb-2">
                        {chip("Pathophysiology")}
                        <p
                            className="mt-2 text-sm sm:text-base font-medium leading-relaxed italic pl-3"
                            style={{ color: inkColor, borderLeft: `2px solid ${theme.accent}` }}
                        >
                            {trimmedLine.split(":")[1]?.trim()}
                        </p>
                    </div>
                );
            }

            if (lowerLine.startsWith("exam tip:") || lowerLine.startsWith("key point:") || lowerLine.startsWith("nck loves this:")) {
                return (
                    <div
                        key={index}
                        className="my-5 p-4 rounded-r-lg"
                        style={{ background: tipBgColor, borderLeft: `4px solid ${theme.tipBorder}` }}
                    >
                        <div className="flex items-center gap-2 mb-1">
                            <Sparkles className="w-4 h-4" style={{ color: theme.tipBorder }} />
                            <span
                                className="text-[10px] uppercase tracking-widest"
                                style={{ color: tipTextColor }}
                            >
                                {lowerLine.startsWith("nck loves this:") ? "NCK Loves This" : "High-Yield Exam Tip"}
                            </span>
                        </div>
                        <p className="text-sm sm:text-base font-bold leading-relaxed" style={{ color: tipTextColor }}>
                            {trimmedLine.split(":")[1]?.trim()}
                        </p>
                    </div>
                );
            }

            if (lowerLine.startsWith("clinical features:") || lowerLine.startsWith("symptoms:")) {
                return (
                    <div key={index} className="mt-5 mb-2">
                        {chip("Clinical Features")}
                        <p className="mt-2 text-sm sm:text-base font-medium leading-relaxed pl-1" style={{ color: inkColor }}>
                            {trimmedLine.split(":")[1]?.trim()}
                        </p>
                    </div>
                );
            }

            if (lowerLine.startsWith("management:") || lowerLine.startsWith("treatment:")) {
                return (
                    <div key={index} className="mt-5 mb-2">
                        {chip("Management Plan")}
                        <p className="mt-2 text-sm sm:text-base font-bold leading-relaxed pl-1" style={{ color: inkColor }}>
                            {trimmedLine.split(":")[1]?.trim()}
                        </p>
                    </div>
                );
            }

            if (lowerLine.startsWith("nck trick:")) {
                return (
                    <div
                        key={index}
                        className="my-3 p-3 rounded-lg"
                        style={{ background: chipBgColor, borderLeft: `4px dashed ${theme.accent}` }}
                    >
                        <span
                            className="text-[9px] uppercase tracking-widest"
                            style={{ color: isDark ? theme.accent : theme.primary }}
                        >
                            NCK Trick
                        </span>
                        <p className="mt-1 text-sm font-medium leading-relaxed" style={{ color: inkColor }}>
                            {trimmedLine.replace(/^nck trick:/i, "").trim()}
                        </p>
                    </div>
                );
            }

            if (trimmedLine.length === 0) return <div key={index} className="h-2" />;

            return (
                <p
                    key={index}
                    className="text-sm sm:text-base leading-relaxed font-medium mb-3 last:mb-0"
                    style={{ color: inkColor }}
                >
                    {trimmedLine}
                </p>
            );
        });
    }, [theme, isDark, inkColor, chipBgColor, tipBgColor, tipTextColor]);

    const tags = useMemo(() => card?.tags?.split(",").slice(0, 5) ?? [], [card?.tags]);

    /* ── early returns ─────────────────────────────────────── */
    if (loading) return <FlashcardSkeleton />;

    if (noCard || !card) {
        if (!isOnline) {
            return (
                <div className="w-full py-10 bg-muted">
                    <div className="flex flex-col items-center text-center px-6">
                        <div className="w-40 h-40 shrink-0">
                            <OfflineLottie />
                        </div>
                        <p className="mt-4 text-muted-foreground font-semibold">You're offline</p>
                        <p className="mt-1 text-sm text-muted-foreground max-w-xs">
                            Flashcards need a connection to load. Come back when you're online.
                        </p>
                    </div>
                </div>
            );
        }
        return (
            <div className="w-full py-10 bg-muted">
                <p className="text-center text-muted-foreground font-semibold">
                    {noCard ? "You've reviewed every flashcard — more coming soon!" : "No flashcard available"}
                </p>
            </div>
        );
    }

    /* ── render ────────────────────────────────────────────── */
    return (
        <>
            <article className="w-full relative rounded-none overflow-hidden bg-white dark:bg-[#161b22]">
                <header className="pt-4 pb-3 px-4 bg-slate-50 dark:bg-white/[0.02]">
                    <div className="flex items-start gap-3">
                        <div
                            className="p-2 rounded-xl flex-shrink-0"
                            style={{ background: `${theme.primary}1a`, color: theme.primary }}
                        >
                            <UnitIcon className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 leading-none mb-1">
                                {card.related_unit || theme.name} · {card.type.replace(/_/g, " ")}
                            </p>
                            {card.title && (
                                <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">
                                    {card.title}
                                </h3>
                            )}
                        </div>
                        {syncing && (
                            <RefreshCw className="w-3.5 h-3.5 text-slate-400 animate-spin shrink-0" />
                        )}
                    </div>

                    <div className="flex flex-wrap gap-1.5 mt-3">
                        {card.difficulty && (
                            <span
                                className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full
                                    ${card.difficulty.toLowerCase() === "hard"
                                        ? "bg-rose-100 text-rose-700 dark:bg-rose-400/10 dark:text-rose-300"
                                        : card.difficulty.toLowerCase() === "medium"
                                            ? "bg-amber-100 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300"
                                            : "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300"
                                    }`}
                            >
                                {card.difficulty}
                            </span>
                        )}
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 dark:bg-white/[0.06] dark:text-slate-300">
                            {card.related_unit || "General"}
                        </span>
                        {pendingSync > 0 && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-400/10 dark:text-blue-300">
                                <CloudOff className="w-3 h-3" />
                                Syncing {pendingSync}
                            </span>
                        )}
                    </div>
                </header>

                <div className="px-4 py-4">
                    <div className="space-y-1">{renderStyledText(card.text)}</div>
                    {card.image_url && !imageFailed && (
                        <div className="mt-4 rounded-xl overflow-hidden min-h-[8rem]">
                            <img
                                src={card.image_url}
                                alt="Study reference"
                                className="w-full h-auto max-h-80 object-contain bg-slate-50 dark:bg-[#0d1117]"
                                loading="lazy"
                                decoding="async"
                                onError={() => setImageFailed(true)}
                            />
                        </div>
                    )}
                </div>

                <div className="grid grid-cols-2 gap-2 mx-4 mb-3">
                    <div className="rounded-xl bg-slate-50 dark:bg-[#0d1117] p-2.5">
                        <div className="flex items-center gap-1.5 mb-1">
                            <Activity className="w-3 h-3 text-slate-400" />
                            <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                Exam priority
                            </p>
                        </div>
                        <p className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                            {card.exam_relevance || "Standard"}
                        </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-[#0d1117] p-2.5">
                        <div className="flex items-center gap-1.5 mb-1">
                            <ImageIcon className="w-3 h-3 text-slate-400" />
                            <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                Reference
                            </p>
                        </div>
                        <p className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                            {card.source || "Verified"}
                        </p>
                    </div>
                </div>

                {tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 px-4 pb-3">
                        {tags.map((tag) => (
                            <span
                                key={tag}
                                className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 dark:bg-white/[0.06] dark:text-slate-300"
                            >
                                <Hash className="w-2.5 h-2.5" />
                                {tag.trim()}
                            </span>
                        ))}
                    </div>
                )}

                {syncError && (
                    <div className="mx-4 mb-2 flex items-center gap-2 px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-400/10 text-rose-700 dark:text-rose-300 text-[11px] font-bold">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span className="flex-1">{syncError}</span>
                    </div>
                )}

                <footer className="px-4 py-3 bg-slate-50 dark:bg-white/[0.02]">
                    <FlashcardFooter
                        views={card.views_count}
                        likes={card.likes_count}
                        saves={card.saves_count}
                        saved={saved}
                        liked={liked}
                        reported={reported}
                        themePrimary={theme.primary}
                        onSave={handleSave}
                        onLike={handleLike}
                        onReport={() =>
                            reported ? fetchAndViewReportReason() : setShowReportDialog(true)
                        }
                    />
                </footer>
            </article>

            <ReportModal
                open={showReportDialog}
                themePrimary={theme.primary}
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

            <ViewReportModal
                show={viewReportReason.show}
                reason={viewReportReason.reason}
                themePrimary={theme.primary}
                onClose={() => setViewReportReason({ show: false, reason: "" })}
            />
        </>
    );
});

export default Flashcard;