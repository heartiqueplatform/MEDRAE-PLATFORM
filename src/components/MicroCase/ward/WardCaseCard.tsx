// src/components/ward/WardCaseCard.tsx
import { useEffect, useRef, useState, useCallback, useMemo, memo } from "react";
import { motion } from "framer-motion";
import {
    ThumbsUp, Bookmark, Award, Eye, CheckCircle2,
    MoreVertical, Trash2, Hash, CloudOff, AlertTriangle,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { playSound } from "@/lib/soundManager";
import { haptic } from "@/lib/haptics";
import MicroCaseComments from "@/components/MicroCase/MicroCaseComments";
import { WardCase, getTemplateDef } from "@/components/MicroCase/wardCaseTypes";
import { UserAvatar } from "@/components/ui/avatar";
import { readCachedState, writeCachedState } from "./cardStateCache";
import {
    enqueueWardMutation, pendingCountForUser,
    onQueueChange, onMutationResult, setQueueUser,
} from "./cardMutationQueue";

const SECTION_BG = {
    light: "bg-slate-50",
    dark: "dark:bg-[#161b22]",
};

const inFlightStateByKey = new Map<string, Promise<void>>();

function isOffline(): boolean {
    return typeof navigator !== "undefined" && navigator.onLine === false;
}

function safeHaptic(ms: number) {
    try { haptic(ms); } catch { /* ignore */ }
}

interface Props {
    wardCase: WardCase;
    currentUser: any;
    onDeleted?: (id: string) => void;
}

export default memo(function WardCaseCard({ wardCase, currentUser, onDeleted }: Props) {
    const userId = currentUser?.id ?? null;

    const initial = userId ? readCachedState(userId, wardCase.id) : null;
    const [liked, setLiked] = useState(initial?.liked ?? false);
    const [bookmarked, setBookmarked] = useState(initial?.bookmarked ?? false);
    const [endorsed, setEndorsed] = useState(initial?.endorsed ?? false);

    const [likes, setLikes] = useState(wardCase.likes_count);
    const [bookmarks, setBookmarks] = useState(wardCase.bookmarks_count);
    const [endorsements, setEndorsements] = useState(wardCase.endorsements_count);
    const [commentsCount, setCommentsCount] = useState(wardCase.comments_count);
    const [commentsOpen, setCommentsOpen] = useState(false);
    const [showMenu, setShowMenu] = useState(false);
    const [pendingSync, setPendingSync] = useState(0);
    const [syncError, setSyncError] = useState<string | null>(null);

    const isMountedRef = useRef(true);
    useEffect(() => {
        isMountedRef.current = true;
        return () => { isMountedRef.current = false; };
    }, []);

    const isMine = userId === wardCase.user_id;
    const def = getTemplateDef(wardCase.template);

    const likedRef = useRef(liked);
    const bookmarkedRef = useRef(bookmarked);
    const endorsedRef = useRef(endorsed);
    useEffect(() => { likedRef.current = liked; }, [liked]);
    useEffect(() => { bookmarkedRef.current = bookmarked; }, [bookmarked]);
    useEffect(() => { endorsedRef.current = endorsed; }, [endorsed]);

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
            if (m.caseId !== wardCase.id) return;

            if (m.kind === "like") {
                setLiked((cur) => {
                    const expectedAfterReject = m.op === "add" ? false : true;
                    if (cur === expectedAfterReject) return cur;
                    setLikes((n) => Math.max(0, n + (m.op === "add" ? -1 : 1)));
                    return expectedAfterReject;
                });
                setSyncError("Couldn't save your like — tap again");
            } else if (m.kind === "bookmark") {
                setBookmarked((cur) => {
                    const expectedAfterReject = m.op === "add" ? false : true;
                    if (cur === expectedAfterReject) return cur;
                    setBookmarks((n) => Math.max(0, n + (m.op === "add" ? -1 : 1)));
                    return expectedAfterReject;
                });
                setSyncError("Couldn't save your bookmark — tap again");
            } else if (m.kind === "endorse") {
                setEndorsed((cur) => {
                    const expectedAfterReject = m.op === "add" ? false : true;
                    if (cur === expectedAfterReject) return cur;
                    setEndorsements((n) => Math.max(0, n + (m.op === "add" ? -1 : 1)));
                    return expectedAfterReject;
                });
                setSyncError("Couldn't save your endorsement — tap again");
            } else if (m.kind === "delete") {
                setSyncError("Couldn't delete — tap again");
            }
        });
        return () => { unsubPending(); unsubResult(); };
    }, [userId, wardCase.id]);

    useEffect(() => {
        if (!syncError) return;
        const t = setTimeout(() => setSyncError(null), 4000);
        return () => clearTimeout(t);
    }, [syncError]);

    /* ── Load interaction state (cache-first, offline-safe) ── */
    useEffect(() => {
        if (!userId) return;

        const cached = readCachedState(userId, wardCase.id);
        if (cached) {
            setLiked(cached.liked);
            setBookmarked(cached.bookmarked);
            setEndorsed(cached.endorsed);
            return;
        }

        if (isOffline()) return;

        const key = `${userId}_${wardCase.id}`;
        if (inFlightStateByKey.has(key)) return;

        const p = (async () => {
            try {
                const { data } = await supabase.rpc("get_ward_case_state", {
                    p_case_id: wardCase.id,
                });
                const row = (data ?? [])[0];
                if (row && isMountedRef.current) {
                    const next = {
                        liked: !!row.has_liked,
                        bookmarked: !!row.has_bookmarked,
                        endorsed: !!row.has_endorsed,
                    };
                    setLiked(next.liked);
                    setBookmarked(next.bookmarked);
                    setEndorsed(next.endorsed);
                    writeCachedState(userId, wardCase.id, next);
                }
            } catch {
                /* silent */
            } finally {
                inFlightStateByKey.delete(key);
            }
        })();

        inFlightStateByKey.set(key, p);
    }, [wardCase.id, userId]);

    /* ── Mark seen once per card per session ── */
    useEffect(() => {
        if (!userId) return;
        const seenKey = `ward_case_seen_v1_${wardCase.id}`;
        try {
            if (sessionStorage.getItem(seenKey)) return;
        } catch { /* ignore */ }
        if (isOffline()) return;

        supabase
            .rpc("mark_ward_case_seen", { p_case_id: wardCase.id })
            .then(({ error }) => {
                if (error) {
                    console.warn("[WardCase] mark seen failed:", error.message);
                    return;
                }
                try { sessionStorage.setItem(seenKey, "1"); } catch { /* ignore */ }
            });
    }, [wardCase.id, userId]);

    const persistFlags = useCallback(
        (next: { liked: boolean; bookmarked: boolean; endorsed: boolean }) => {
            if (!userId) return;
            writeCachedState(userId, wardCase.id, next);
        },
        [userId, wardCase.id]
    );

    /* ── Like / bookmark / endorse — optimistic + queued ───── */
    const toggleLike = useCallback(async () => {
        if (!userId) return;
        safeHaptic(10);
        setSyncError(null);
        const next = !liked;
        if (!next && likes <= 0) return;

        setLiked(next);
        setLikes((n) => Math.max(0, n + (next ? 1 : -1)));
        persistFlags({
            liked: next,
            bookmarked: bookmarkedRef.current,
            endorsed: endorsedRef.current,
        });
        await enqueueWardMutation({
            userId,
            caseId: wardCase.id,
            kind: "like",
            op: next ? "add" : "remove",
        });
    }, [liked, likes, wardCase.id, userId, persistFlags]);

    const toggleBookmark = useCallback(async () => {
        if (!userId) return;
        safeHaptic(10);
        setSyncError(null);
        const next = !bookmarked;
        if (!next && bookmarks <= 0) return;

        setBookmarked(next);
        setBookmarks((n) => Math.max(0, n + (next ? 1 : -1)));
        persistFlags({
            liked: likedRef.current,
            bookmarked: next,
            endorsed: endorsedRef.current,
        });
        await enqueueWardMutation({
            userId,
            caseId: wardCase.id,
            kind: "bookmark",
            op: next ? "add" : "remove",
        });
    }, [bookmarked, bookmarks, wardCase.id, userId, persistFlags]);

    const toggleEndorse = useCallback(async () => {
        if (!userId) return;
        safeHaptic(10);
        setSyncError(null);
        const next = !endorsed;
        if (!next && endorsements <= 0) return;

        setEndorsed(next);
        setEndorsements((n) => Math.max(0, n + (next ? 1 : -1)));
        if (next) {
            try { playSound("tap-correct", false); } catch { /* ignore */ }
        }
        persistFlags({
            liked: likedRef.current,
            bookmarked: bookmarkedRef.current,
            endorsed: next,
        });
        await enqueueWardMutation({
            userId,
            caseId: wardCase.id,
            kind: "endorse",
            op: next ? "add" : "remove",
        });
    }, [endorsed, endorsements, wardCase.id, userId, persistFlags]);

    /* ── Delete — optimistic + queued ──────────────────────── */
    const handleDelete = useCallback(async () => {
        if (!isMine || !userId) return;
        if (!confirm("Delete this case? Comments will be lost.")) return;
        setSyncError(null);
        onDeleted?.(wardCase.id);
        await enqueueWardMutation({
            userId,
            caseId: wardCase.id,
            kind: "delete",
            op: "add",
        });
    }, [isMine, userId, wardCase.id, onDeleted]);

    /* ── Close menu on outside click ───────────────────────── */
    useEffect(() => {
        if (!showMenu) return;
        const onDocClick = () => setShowMenu(false);
        const t = setTimeout(() => {
            document.addEventListener("click", onDocClick);
        }, 0);
        return () => {
            clearTimeout(t);
            document.removeEventListener("click", onDocClick);
        };
    }, [showMenu]);

    const renderContent = () => {
        const c = wardCase.content || {};
        const sections: { label: string; value: any }[] = [];

        if (wardCase.template === "ward") {
            sections.push(
                { label: "Patient scenario", value: c.scenario },
                { label: "Critical question", value: c.question },
                { label: "Correct response", value: c.answer },
                { label: "Clinical rationale", value: c.rationale }
            );
        } else if (wardCase.template === "exam") {
            sections.push(
                { label: "Question", value: c.question },
                {
                    label: "Options",
                    value: (
                        <div className="grid grid-cols-1 gap-1 mt-1">
                            {["A", "B", "C", "D"].map((k) => {
                                const opt = c[`option${k}`];
                                if (!opt) return null;
                                const correct = c.correctAnswer === k;
                                return (
                                    <div
                                        key={k}
                                        className={`flex gap-2 px-2 py-1.5 rounded-lg text-[12px] ${correct
                                            ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 font-bold"
                                            : "bg-gray-100 dark:bg-[#21262d] text-gray-800 dark:text-[#e6edf3]"
                                            }`}
                                    >
                                        <span className="font-bold">{k}.</span>
                                        <span className="flex-1">{opt}</span>
                                        {correct && <CheckCircle2 size={13} className="mt-0.5" />}
                                    </div>
                                );
                            })}
                        </div>
                    ),
                },
                { label: "Explanation", value: c.explanation }
            );
        } else if (wardCase.template === "reflection") {
            sections.push(
                { label: "Situation", value: c.situation },
                { label: "My role", value: c.role },
                { label: "What I did", value: c.action },
                { label: "Outcome & lesson", value: c.outcome }
            );
        } else if (wardCase.template === "drug") {
            sections.push(
                { label: "Prescription", value: c.prescription },
                { label: "Patient", value: c.patient },
                { label: "Question", value: c.question },
                { label: "Answer + steps", value: c.answer }
            );
        } else if (wardCase.template === "osce") {
            sections.push(
                { label: "Setting", value: c.setting },
                { label: "Complaint", value: c.complaint },
                { label: "Checklist", value: c.checklist },
                { label: "Correct steps", value: c.correctSteps }
            );
        }

        return (
            <div className="space-y-2">
                {sections
                    .filter((s) => s.value)
                    .map((s) => (
                        <div
                            key={s.label}
                            className={`p-2.5 rounded-xl ${SECTION_BG.light} ${SECTION_BG.dark}`}
                        >
                            <p className="text-[9.5px] uppercase tracking-widest font-bold text-gray-600 dark:text-[#8b949e] mb-1">
                                {s.label}
                            </p>
                            {typeof s.value === "string" ? (
                                <p className="text-[13px] leading-relaxed text-gray-900 dark:text-[#e6edf3] whitespace-pre-wrap">
                                    {s.value}
                                </p>
                            ) : (
                                s.value
                            )}
                        </div>
                    ))}
            </div>
        );
    };

    return (
        <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="bg-white dark:bg-[#0d1117] rounded-2xl overflow-hidden"
        >
            {/* Author header */}
            <div className="flex items-center gap-2.5 px-3 pt-3 pb-2">
                <UserAvatar
                    src={wardCase.author_avatar}
                    name={wardCase.author_name}
                    size="sm"
                    className="!w-9 !h-9 shrink-0"
                />
                <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-bold text-gray-900 dark:text-[#e6edf3] truncate">
                        {wardCase.author_name}
                    </p>
                    <p className="text-[10.5px] text-gray-500 dark:text-[#8b949e] flex items-center gap-1">
                        <span className="text-[13px]">{def.emoji}</span>
                        <span className="font-medium">{def.label}</span>
                        <span>·</span>
                        <span>
                            {new Date(wardCase.created_at).toLocaleDateString(undefined, {
                                month: "short",
                                day: "numeric",
                            })}
                        </span>
                    </p>
                </div>
                {pendingSync > 0 && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-700 dark:text-blue-300 shrink-0">
                        <CloudOff size={11} />
                        {pendingSync}
                    </span>
                )}
                {isMine && (
                    <div className="relative">
                        <button
                            onClick={(e) => { e.stopPropagation(); setShowMenu((v) => !v); }}
                            className="p-1.5 rounded-full hover:bg-gray-100 dark:hover:bg-[#161b22] transition"
                            aria-label="Menu"
                        >
                            <MoreVertical size={16} className="text-gray-500 dark:text-[#8b949e]" />
                        </button>
                        {showMenu && (
                            <div
                                className="absolute right-0 top-9 z-20 bg-white dark:bg-[#161b22] rounded-lg overflow-hidden"
                                onClick={(e) => e.stopPropagation()}
                            >
                                <button
                                    onClick={() => {
                                        setShowMenu(false);
                                        handleDelete();
                                    }}
                                    className="flex items-center gap-2 px-3 py-2 text-[12px] font-bold text-red-600 hover:bg-gray-100 dark:hover:bg-[#21262d] whitespace-nowrap"
                                >
                                    <Trash2 size={13} />
                                    Delete
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Title */}
            <div className="px-3 pb-2">
                <h3 className="text-[15px] font-bold text-gray-900 dark:text-[#e6edf3] leading-snug">
                    {wardCase.title}
                </h3>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {wardCase.related_unit && (
                        <span className="text-[9.5px] font-bold uppercase px-2 py-0.5 rounded-md bg-blue-100 text-blue-700 dark:bg-[#0d1c2e] dark:text-blue-300">
                            {wardCase.related_unit}
                        </span>
                    )}
                    {wardCase.difficulty && (
                        <span
                            className={`text-[9.5px] font-bold uppercase px-2 py-0.5 rounded-md ${wardCase.difficulty === "hard"
                                ? "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300"
                                : wardCase.difficulty === "medium"
                                    ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                    : "bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-300"
                                }`}
                        >
                            {wardCase.difficulty}
                        </span>
                    )}
                </div>
            </div>

            {/* Image */}
            {wardCase.content?.image_url && (
                <div className="px-3 pb-2">
                    <CaseImage src={wardCase.content.image_url} alt={wardCase.title} />
                </div>
            )}

            {/* Content sections */}
            <div className="px-3 pb-2">{renderContent()}</div>

            {/* Tags */}
            {wardCase.tags && wardCase.tags.length > 0 && (
                <div className="px-3 pb-2 flex flex-wrap gap-1.5">
                    {wardCase.tags.slice(0, 5).map((tag) => (
                        <span
                            key={tag}
                            className="flex items-center gap-0.5 text-[9px] font-bold text-gray-600 dark:text-[#8b949e] bg-gray-100 dark:bg-[#161b22] px-2 py-1 rounded-full uppercase tracking-tight"
                        >
                            <Hash size={9} />
                            {tag}
                        </span>
                    ))}
                </div>
            )}

            {syncError && (
                <div className="mx-3 mb-2 flex items-center gap-2 px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-400/10 text-rose-700 dark:text-rose-300 text-[11px] font-bold">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span className="flex-1">{syncError}</span>
                </div>
            )}

            {/* Actions — flat separator via bg tone, no border */}
            <div className="px-3 py-2 flex items-center gap-1.5 flex-wrap bg-slate-50 dark:bg-white/[0.02]">
                <button
                    onClick={toggleEndorse}
                    className={`flex items-center justify-center gap-1 h-8 px-2.5 rounded-full text-[11px] font-bold transition ${endorsed
                        ? "bg-blue-500 text-white"
                        : "bg-gray-100 dark:bg-[#161b22] text-gray-700 dark:text-[#8b949e] hover:bg-gray-200 dark:hover:bg-[#21262d]"
                        }`}
                >
                    <ThumbsUp size={12} fill={endorsed ? "currentColor" : "none"} />
                    {endorsements}
                </button>
                <button
                    onClick={toggleBookmark}
                    className={`flex items-center justify-center gap-1 h-8 px-2.5 rounded-full text-[11px] font-bold transition ${bookmarked
                        ? "bg-green-500 text-white"
                        : "bg-gray-100 dark:bg-[#161b22] text-gray-700 dark:text-[#8b949e] hover:bg-gray-200 dark:hover:bg-[#21262d]"
                        }`}
                >
                    <Bookmark size={12} fill={bookmarked ? "currentColor" : "none"} />
                    {bookmarks}
                </button>
                <button
                    onClick={toggleLike}
                    className={`flex items-center justify-center gap-1 h-8 px-2.5 rounded-full text-[11px] font-bold transition ${liked
                        ? "bg-rose-500 text-white"
                        : "bg-gray-100 dark:bg-[#161b22] text-gray-700 dark:text-[#8b949e] hover:bg-gray-200 dark:hover:bg-[#21262d]"
                        }`}
                >
                    <Award size={12} fill={liked ? "currentColor" : "none"} />
                    {likes}
                </button>
                <div className="flex items-center gap-1 ml-auto text-[11px] font-bold text-gray-600 dark:text-[#8b949e]">
                    <Eye size={12} />
                    {wardCase.views_count}
                </div>
            </div>

            {/* Comments (CenteredModal via MicroCaseComments) */}
            <div className="px-2 pb-2">
                <MicroCaseComments
                    cardId={wardCase.id}
                    user={currentUser}
                    commentsCount={commentsCount}
                    onCountChange={setCommentsCount}
                    open={commentsOpen}
                    onToggleOpen={() => setCommentsOpen((v) => !v)}
                    variant="ward"
                />
            </div>
        </motion.div>
    );
});

const CaseImage = memo(function CaseImage({ src, alt }: { src: string; alt: string }) {
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        setFailed(false);
    }, [src]);

    const optimizedSrc = useMemo(
        () => src.replace("/upload/", "/upload/w_800,f_auto,q_auto/"),
        [src]
    );

    return (
        <div className="w-full aspect-video rounded-xl bg-black overflow-hidden">
            {failed ? (
                <div className="w-full h-full flex items-center justify-center bg-slate-100 dark:bg-[#161b22]">
                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                        Image unavailable offline
                    </span>
                </div>
            ) : (
                <img
                    src={optimizedSrc}
                    alt={alt}
                    className="w-full h-full object-contain"
                    loading="lazy"
                    onError={() => setFailed(true)}
                />
            )}
        </div>
    );
});