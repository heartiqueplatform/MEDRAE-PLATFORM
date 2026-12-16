import { useEffect, useRef, useState, useCallback, useMemo, memo } from "react";
import { motion } from "framer-motion";
import {
    ThumbsUp, Bookmark, Flag, Eye, CheckCircle2, Award,
    MessageCircle, MoreVertical, Trash2, Hash,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { playSound } from "@/lib/soundManager";
import { haptic } from "@/lib/haptics";
import MicroCaseComments from "./MicroCaseComments";
import { WardCase, getTemplateDef } from "./wardCaseTypes";
import { UserAvatar } from "@/components/ui/avatar";

const SECTION_BG = {
    light: "bg-slate-50",
    dark: "dark:bg-[#161b22]",
};

// ── cache config ───────────────────────────────────────────
const STATE_CACHE_PREFIX = "ward_case_state_v1_";
const STATE_TTL_MS = 5 * 60 * 1000;

interface CachedState {
    liked: boolean;
    bookmarked: boolean;
    endorsed: boolean;
    ts: number;
}

function stateKey(userId: string, caseId: string): string {
    return `${STATE_CACHE_PREFIX}${userId}_${caseId}`;
}

// Module-level in-flight dedupe, keyed by userId + caseId.
const inFlightStateByKey = new Map<string, Promise<void>>();

function readCachedState(userId: string, caseId: string): CachedState | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(stateKey(userId, caseId));
        if (!raw) return null;
        const parsed = JSON.parse(raw) as CachedState;
        if (Date.now() - (parsed.ts ?? 0) > STATE_TTL_MS) return null;
        return parsed;
    } catch {
        return null;
    }
}

function writeCachedState(userId: string, caseId: string, state: Omit<CachedState, "ts">) {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(
            stateKey(userId, caseId),
            JSON.stringify({ ...state, ts: Date.now() })
        );
    } catch { /* quota */ }
}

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

    // Seed interaction state from cache on first paint.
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

    const isMountedRef = useRef(true);
    useEffect(() => {
        isMountedRef.current = true;
        return () => { isMountedRef.current = false; };
    }, []);

    const isMine = userId === wardCase.user_id;
    const def = getTemplateDef(wardCase.template);

    // Refs mirror current flags for cache writes without re-running effects.
    const likedRef = useRef(liked);
    const bookmarkedRef = useRef(bookmarked);
    const endorsedRef = useRef(endorsed);
    useEffect(() => { likedRef.current = liked; }, [liked]);
    useEffect(() => { bookmarkedRef.current = bookmarked; }, [bookmarked]);
    useEffect(() => { endorsedRef.current = endorsed; }, [endorsed]);

    // ── Load my interaction state (cache-first, TTL-gated, offline-safe) ──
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
                // silent — cache-first
            } finally {
                inFlightStateByKey.delete(key);
            }
        })();

        inFlightStateByKey.set(key, p);
    }, [wardCase.id, userId]);

    // ── Mark seen once per card per session ──
    useEffect(() => {
        if (!userId) return;

        const seenKey = `ward_case_seen_v1_${wardCase.id}`;
        try {
            if (sessionStorage.getItem(seenKey)) return;
        } catch {
            /* storage blocked — fall through */
        }

        if (isOffline()) return;

        supabase
            .rpc("mark_ward_case_seen", { p_case_id: wardCase.id })
            .then(({ error }) => {
                if (error) {
                    console.warn("[WardCase] mark seen failed:", error.message);
                    return;
                }
                // Only guard on success so a failure retries next mount.
                try { sessionStorage.setItem(seenKey, "1"); } catch { /* ignore */ }
            });
    }, [wardCase.id, userId]);

    const persistFlags = useCallback((next: { liked: boolean; bookmarked: boolean; endorsed: boolean }) => {
        if (!userId) return;
        writeCachedState(userId, wardCase.id, next);
    }, [userId, wardCase.id]);

    const toggleLike = useCallback(async () => {
        if (!userId) return;
        const next = !liked;
        const prevLiked = liked;
        setLiked(next);
        setLikes((n) => Math.max(0, n + (next ? 1 : -1)));
        safeHaptic(10);
        if (isOffline()) {
            persistFlags({
                liked: next,
                bookmarked: bookmarkedRef.current,
                endorsed: endorsedRef.current,
            });
            return;
        }
        try {
            if (next) {
                await supabase
                    .from("user_ward_case_likes")
                    .insert({ case_id: wardCase.id, user_id: userId });
            } else {
                await supabase
                    .from("user_ward_case_likes")
                    .delete()
                    .match({ case_id: wardCase.id, user_id: userId });
            }
            persistFlags({
                liked: next,
                bookmarked: bookmarkedRef.current,
                endorsed: endorsedRef.current,
            });
        } catch {
            // Rollback both UI and cache.
            setLiked(prevLiked);
            setLikes((n) => Math.max(0, n + (next ? -1 : 1)));
            persistFlags({
                liked: prevLiked,
                bookmarked: bookmarkedRef.current,
                endorsed: endorsedRef.current,
            });
        }
    }, [liked, wardCase.id, userId, persistFlags]);

    const toggleBookmark = useCallback(async () => {
        if (!userId) return;
        const next = !bookmarked;
        const prevBookmarked = bookmarked;
        setBookmarked(next);
        setBookmarks((n) => Math.max(0, n + (next ? 1 : -1)));
        safeHaptic(10);
        if (isOffline()) {
            persistFlags({
                liked: likedRef.current,
                bookmarked: next,
                endorsed: endorsedRef.current,
            });
            return;
        }
        try {
            if (next) {
                await supabase
                    .from("user_ward_case_bookmarks")
                    .insert({ case_id: wardCase.id, user_id: userId });
            } else {
                await supabase
                    .from("user_ward_case_bookmarks")
                    .delete()
                    .match({ case_id: wardCase.id, user_id: userId });
            }
            persistFlags({
                liked: likedRef.current,
                bookmarked: next,
                endorsed: endorsedRef.current,
            });
        } catch {
            setBookmarked(prevBookmarked);
            setBookmarks((n) => Math.max(0, n + (next ? -1 : 1)));
            persistFlags({
                liked: likedRef.current,
                bookmarked: prevBookmarked,
                endorsed: endorsedRef.current,
            });
        }
    }, [bookmarked, wardCase.id, userId, persistFlags]);

    const toggleEndorse = useCallback(async () => {
        if (!userId) return;
        const next = !endorsed;
        const prevEndorsed = endorsed;
        setEndorsed(next);
        setEndorsements((n) => Math.max(0, n + (next ? 1 : -1)));
        safeHaptic(10);
        if (isOffline()) {
            persistFlags({
                liked: likedRef.current,
                bookmarked: bookmarkedRef.current,
                endorsed: next,
            });
            return;
        }
        try {
            if (next) {
                await supabase
                    .from("user_ward_case_endorsements")
                    .insert({ case_id: wardCase.id, user_id: userId });
                try { playSound("tap-correct", false); } catch { /* ignore */ }
            } else {
                await supabase
                    .from("user_ward_case_endorsements")
                    .delete()
                    .match({ case_id: wardCase.id, user_id: userId });
            }
            persistFlags({
                liked: likedRef.current,
                bookmarked: bookmarkedRef.current,
                endorsed: next,
            });
        } catch {
            setEndorsed(prevEndorsed);
            setEndorsements((n) => Math.max(0, n + (next ? -1 : 1)));
            persistFlags({
                liked: likedRef.current,
                bookmarked: bookmarkedRef.current,
                endorsed: prevEndorsed,
            });
        }
    }, [endorsed, wardCase.id, userId, persistFlags]);

    const handleDelete = useCallback(async () => {
        if (!isMine) return;
        if (!confirm("Delete this case? Comments will be lost.")) return;
        try {
            await supabase.from("user_ward_cases").delete().eq("id", wardCase.id);
            onDeleted?.(wardCase.id);
        } catch (err) {
            console.warn("[WardCase] delete failed:", err);
        }
    }, [isMine, wardCase.id, onDeleted]);

    // Close menu on outside click.
    useEffect(() => {
        if (!showMenu) return;
        const onDocClick = () => setShowMenu(false);
        // Defer so the open-click that triggered this effect doesn't immediately close it.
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
                                className="absolute right-0 top-9 z-20 bg-white dark:bg-[#161b22] rounded-lg overflow-hidden shadow-lg"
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

            {/* Actions */}
            <div className="px-3 py-2 flex items-center gap-1.5 flex-wrap border-t border-gray-100 dark:border-[#30363d]">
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

            {/* Comments */}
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

// ── Case image with fixed-aspect container + offline/broken fallback ──
const CaseImage = memo(function CaseImage({ src, alt }: { src: string; alt: string }) {
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        setFailed(false);
    }, [src]);

    // Transform to a lighter variant. Computed once per src change.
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