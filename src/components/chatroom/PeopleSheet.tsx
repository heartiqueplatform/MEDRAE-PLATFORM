// src/components/chatroom/PeopleSheet.tsx
// ─────────────────────────────────────────────────────────────
// Find people: Search / Suggested / Invite.
// Uses CenteredModal (mobile sheet + desktop card).
//   • Suggests up to 100 people (same-institution first)
//   • Cache-first for suggestions (60s TTL, per-user)
//   • Debounced search with request dedupe
//   • Invite tab — big tap-friendly share buttons with real
//     WhatsApp / Telegram marks + native share sheet fallback
// ─────────────────────────────────────────────────────────────
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    Search, UserPlus, Share2, Loader2, GraduationCap, RefreshCw,
    Link as LinkIcon, Check, MoreHorizontal,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import { supabase } from "@/lib/supabaseClient";
import { CenteredModal } from "@/components/ui/CenteredModal";
import { getCached, setCached } from "./chatCache";
import { WhatsAppIcon, TelegramIcon } from "@/components/icons/SocialIcons";
// Referral helpers — same ones used by Referral.tsx
import {
    getMyReferralCode,
    buildReferralLink,
    buildWhatsAppMessage,
} from "@/lib/referrals";

export interface PersonResult {
    user_id: string;
    name: string;
    avatar_url: string | null;
}

export interface SuggestedPerson extends PersonResult {
    institution: string | null;
    same_institution: boolean;
}

interface Props {
    open: boolean;
    onClose: () => void;
    currentUserId: string;
    suggested: PersonResult[];
    onSearch: (q: string) => Promise<PersonResult[]>;
    onOpenUser: (user: PersonResult) => void;
    inviteUrl?: string;
}

type Tab = "search" | "suggested" | "invite";

const SUGGESTION_LIMIT = 100;
const SUGGESTION_CACHE_TTL = 60 * 1000;
const SUGGESTION_CACHE_PREFIX = "people_suggestions_v1_";
const SEARCH_DEBOUNCE_MS = 250;

function initials(name: string | null | undefined): string {
    const n = (name || "?").trim();
    if (!n) return "?";
    const parts = n.split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
}

function cleanInstitution(v: unknown): string | null {
    if (typeof v !== "string") return null;
    const t = v.trim();
    if (!t || t === "other") return null;
    return t;
}

export default function PeopleSheet({
    open,
    onClose,
    currentUserId,
    suggested,
    onSearch,
    onOpenUser,
    inviteUrl,
}: Props) {
    const [tab, setTab] = useState<Tab>("suggested");
    const [query, setQuery] = useState("");
    const [results, setResults] = useState<PersonResult[]>([]);
    const [searching, setSearching] = useState(false);
    const [suggestions, setSuggestions] = useState<SuggestedPerson[]>([]);
    const [suggestionsLoading, setSuggestionsLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    // Referral code + invite link state
    const [referralCode, setReferralCode] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);

    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const lastQueryRef = useRef("");
    const inflightSuggestRef = useRef<Promise<void> | null>(null);

    const suggestionsCacheKey = currentUserId
        ? `${SUGGESTION_CACHE_PREFIX}${currentUserId}`
        : null;

    // ── Load referral code (used by the Invite tab) ────────────
    useEffect(() => {
        if (!open || !currentUserId) return;
        let cancelled = false;
        (async () => {
            try {
                const code = await getMyReferralCode(currentUserId);
                if (!cancelled) setReferralCode(code || null);
            } catch (err) {
                console.warn("[people] referral code fetch failed:", err);
            }
        })();
        return () => { cancelled = true; };
    }, [open, currentUserId]);

    // ── Load suggestions (cache-first, then network) ───────────
    const loadSuggestions = useCallback(async (force = false) => {
        if (!currentUserId || !suggestionsCacheKey) return;
        if (!force) {
            const cached = getCached<SuggestedPerson[]>(suggestionsCacheKey);
            if (cached && cached.length > 0) {
                setSuggestions(cached);
                return;
            }
        }
        if (inflightSuggestRef.current) return inflightSuggestRef.current;

        setSuggestionsLoading(true);
        const p = (async () => {
            try {
                const { data: meRow } = await supabase
                    .from("profiles")
                    .select("institution")
                    .eq("user_id", currentUserId)
                    .maybeSingle();
                const myInstitution = cleanInstitution((meRow as any)?.institution);

                const { data: tRows } = await supabase
                    .from("dm_threads")
                    .select("user_a, user_b")
                    .or(`user_a.eq.${currentUserId},user_b.eq.${currentUserId}`);
                const excludeIds = new Set<string>([currentUserId]);
                (tRows || []).forEach((t: any) => {
                    const other = t.user_a === currentUserId ? t.user_b : t.user_a;
                    if (other) excludeIds.add(other);
                });

                const fetchLimit = SUGGESTION_LIMIT * 2;
                const { data: pRows, error } = await supabase
                    .from("profiles")
                    .select("user_id, name, avatar_url, institution")
                    .order("name", { ascending: true })
                    .limit(fetchLimit);
                if (error) throw error;

                const list: SuggestedPerson[] = [];
                for (const p of (pRows || []) as any[]) {
                    if (!p?.user_id) continue;
                    if (excludeIds.has(p.user_id)) continue;
                    const inst = cleanInstitution(p.institution);
                    list.push({
                        user_id: p.user_id,
                        name: p.name || "Unknown",
                        avatar_url: p.avatar_url ?? null,
                        institution: inst,
                        same_institution: !!myInstitution && inst === myInstitution,
                    });
                }

                list.sort((a, b) => {
                    if (a.same_institution !== b.same_institution) {
                        return a.same_institution ? -1 : 1;
                    }
                    return a.name.localeCompare(b.name);
                });

                const top = list.slice(0, SUGGESTION_LIMIT);
                setSuggestions(top);
                setCached(suggestionsCacheKey, top, SUGGESTION_CACHE_TTL);
            } catch (err) {
                console.warn("[people] suggestions fetch failed:", err);
            } finally {
                setSuggestionsLoading(false);
                inflightSuggestRef.current = null;
            }
        })();
        inflightSuggestRef.current = p;
        return p;
    }, [currentUserId, suggestionsCacheKey]);

    useEffect(() => {
        if (!open) return;
        void loadSuggestions(false);
    }, [open, loadSuggestions]);

    useEffect(() => {
        if (open) {
            setTab("suggested");
            setQuery("");
            setResults([]);
            setSearching(false);
            lastQueryRef.current = "";
            setCopied(false);
        }
        return () => {
            if (debounceRef.current) {
                clearTimeout(debounceRef.current);
                debounceRef.current = null;
            }
        };
    }, [open]);

    // ── Debounced search ──────────────────────────────────────
    useEffect(() => {
        if (!open || tab !== "search") return;
        const q = query.trim();
        if (debounceRef.current) clearTimeout(debounceRef.current);

        if (!q) {
            setResults([]);
            setSearching(false);
            lastQueryRef.current = "";
            return;
        }
        if (q === lastQueryRef.current) return;

        setSearching(true);
        debounceRef.current = setTimeout(async () => {
            try {
                const found = await onSearch(q);
                lastQueryRef.current = q;
                setResults(found || []);
            } finally {
                setSearching(false);
            }
        }, SEARCH_DEBOUNCE_MS);

        return () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
        };
    }, [query, tab, open, onSearch]);

    const displayedSuggestions: SuggestedPerson[] = useMemo(() => {
        if (suggestions.length > 0) return suggestions;
        return suggested
            .filter((u) => u.user_id !== currentUserId)
            .map((u) => ({
                user_id: u.user_id,
                name: u.name,
                avatar_url: u.avatar_url,
                institution: null,
                same_institution: false,
            }));
    }, [suggestions, suggested, currentUserId]);

    const handlePick = (u: PersonResult) => {
        try { haptic(20); } catch { /* ignore */ }
        onOpenUser(u);
    };

    const handleRefresh = () => {
        if (suggestionsLoading || refreshing) return;
        setRefreshing(true);
        void loadSuggestions(true).finally(() => setRefreshing(false));
    };

    // ── Invite actions ────────────────────────────────────────
    const referralLink = useMemo(() => {
        if (inviteUrl) return inviteUrl;
        if (referralCode) {
            try { return buildReferralLink(referralCode); } catch { /* fallthrough */ }
        }
        if (typeof window !== "undefined") {
            return `${window.location.origin}/invite`;
        }
        return "https://medrae.vercel.app/";
    }, [inviteUrl, referralCode]);

    // Build the share message once
    const inviteText = useMemo(() => {
        if (referralCode) {
            try { return buildWhatsAppMessage(referralCode); } catch { /* fallthrough */ }
        }
        return `Join me on Medrae Nursing — the nursing study platform. ${referralLink}`;
    }, [referralCode, referralLink]);

    const shareOnWhatsApp = () => {
        try { haptic(20); } catch { /* ignore */ }
        try {
            window.open(`https://wa.me/?text=${encodeURIComponent(inviteText)}`, "_blank");
        } catch (err) {
            console.warn("[people] WhatsApp share failed:", err);
        }
    };

    const shareOnTelegram = () => {
        try { haptic(20); } catch { /* ignore */ }
        try {
            const text = referralCode
                ? `Join me on Medrae — nursing quizzes, past papers, and a full NCK curriculum. You get 1 day of Premium when you sign up:`
                : `Ready to level up your nursing knowledge? Join Medrae.`;
            window.open(
                `https://t.me/share/url?url=${encodeURIComponent(referralLink)}&text=${encodeURIComponent(text)}`,
                "_blank"
            );
        } catch (err) {
            console.warn("[people] Telegram share failed:", err);
        }
    };

    // Native share sheet — SMS, email, Slack, whatever the user has.
    // Falls back to copy if the browser doesn't support it.
    const shareNative = async () => {
        try { haptic(20); } catch { /* ignore */ }
        try {
            const nav = navigator as Navigator & {
                share?: (data: { title?: string; text?: string; url?: string }) => Promise<void>;
            };
            if (nav.share) {
                await nav.share({
                    title: "Medrae",
                    text: inviteText,
                    url: referralLink,
                });
                return;
            }
        } catch (err) {
            // User cancelled share — silent
            if ((err as any)?.name !== "AbortError") {
                console.warn("[people] native share failed:", err);
            }
            return;
        }
        // Fallback: copy
        await copyLink();
    };

    // Mobile-safe copy: prefers navigator.clipboard, falls back to
    // textarea + execCommand (works in every browser including old WebViews).
    const copyLink = () => {
        try { haptic(20); } catch { /* ignore */ }

        // Copy the FULL message (contains the link + invite text) — not just
        // the raw URL — so a user pasting into SMS/WhatsApp has everything.
        const textToCopy = `${inviteText}\n${referralLink}`;

        const showCopied = () => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        };

        const fallbackExecCommand = () => {
            try {
                const ta = document.createElement("textarea");
                ta.value = textToCopy;
                ta.setAttribute("readonly", "");
                ta.style.position = "fixed";
                ta.style.top = "0";
                ta.style.left = "0";
                ta.style.opacity = "0";
                ta.style.pointerEvents = "none";
                document.body.appendChild(ta);
                ta.focus();
                ta.select();
                ta.setSelectionRange(0, textToCopy.length);
                const ok = document.execCommand("copy");
                document.body.removeChild(ta);
                if (ok) {
                    showCopied();
                } else {
                    console.warn("[people] execCommand copy returned false");
                }
            } catch (err) {
                console.warn("[people] fallback copy failed:", err);
            }
        };

        // Try clipboard API first
        if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(textToCopy)
                .then(() => showCopied())
                .catch(() => fallbackExecCommand());
        } else {
            fallbackExecCommand();
        }
    };
    // ── RENDER ────────────────────────────────────────────────
    return (
        <CenteredModal
            open={open}
            onClose={onClose}
            title="Find people"
            subtitle="Search Medrae members or invite a friend"
            maxWidthClass="max-w-md"
            maxHeight="82vh"
        >
            {/* TABS */}
            <div className="px-4 pb-3 shrink-0">
                <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-white/[0.06]">
                    <TabBtn active={tab === "search"} onClick={() => setTab("search")}>
                        <Search size={13} /> Search
                    </TabBtn>
                    <TabBtn active={tab === "suggested"} onClick={() => setTab("suggested")}>
                        <UserPlus size={13} /> Suggested
                    </TabBtn>
                    <TabBtn active={tab === "invite"} onClick={() => setTab("invite")}>
                        <Share2 size={13} /> Invite
                    </TabBtn>
                </div>
            </div>

            {/* BODY */}
            <div className="px-4 pb-4">

                {/* ── SEARCH ──────────────────────────────────── */}
                {tab === "search" && (
                    <>
                        <div className="relative mb-3">
                            <Search
                                className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none"
                                strokeWidth={2}
                            />
                            <input
                                autoFocus
                                type="text"
                                inputMode="search"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Search by name…"
                                className="w-full h-10 pl-9 pr-9 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-sm text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 border-0 outline-none focus:ring-2 focus:ring-slate-300 dark:focus:ring-white/[0.1] transition-all"
                            />
                            {searching && (
                                <Loader2
                                    size={14}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 animate-spin"
                                />
                            )}
                        </div>

                        {!query.trim() && (
                            <EmptyHint text="Type a name to search Medrae members." />
                        )}
                        {query.trim() && !searching && results.length === 0 && (
                            <EmptyHint text={`No one found for "${query.trim()}".`} />
                        )}

                        <div className="space-y-1">
                            {results.map((u) => (
                                <PersonRow key={u.user_id} user={u} onPick={handlePick} />
                            ))}
                        </div>
                    </>
                )}

                {/* ── SUGGESTED ───────────────────────────────── */}
                {tab === "suggested" && (
                    <>
                        <div className="flex items-center justify-between px-1 pb-2">
                            <p className="text-[10.5px] text-slate-400 dark:text-slate-500">
                                {suggestionsLoading
                                    ? "Loading people…"
                                    : displayedSuggestions.length > 0
                                        ? `${displayedSuggestions.length} people · same institution first`
                                        : "No suggestions yet."}
                            </p>
                            <button
                                onClick={handleRefresh}
                                disabled={suggestionsLoading || refreshing}
                                aria-label="Refresh suggestions"
                                className="h-7 w-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-all disabled:opacity-40"
                            >
                                <RefreshCw
                                    size={13}
                                    className={cn((suggestionsLoading || refreshing) && "animate-spin")}
                                />
                            </button>
                        </div>

                        {displayedSuggestions.length === 0 && !suggestionsLoading && (
                            <EmptyHint text="No suggestions yet." />
                        )}

                        <div className="space-y-1">
                            {displayedSuggestions.map((u) => (
                                <PersonRow
                                    key={u.user_id}
                                    user={u}
                                    onPick={handlePick}
                                    sameInstitution={u.same_institution}
                                />
                            ))}
                        </div>
                    </>
                )}

                {/* ── INVITE ──────────────────────────────────── */}
                {tab === "invite" && (
                    <div className="pt-2 pb-2">
                        {/* Header card — soft, light, matches the modal */}
                        <div className="rounded-2xl bg-slate-50 dark:bg-white/[0.03] p-4 mb-4 flex items-center gap-3">
                            <div className="w-11 h-11 rounded-full bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center text-white shrink-0">
                                <Share2 size={20} />
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                                    Invite a friend to Medrae
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                                    They join with your link — you both get rewards.
                                </p>
                            </div>
                        </div>

                        {/* Share buttons — BIG, tap-friendly, one tap → app opens */}
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 px-1">
                            Share via
                        </p>
                        <div className="space-y-2">
                            {/* WhatsApp — big tap target */}
                            <button
                                onClick={shareOnWhatsApp}
                                className="w-full flex items-center gap-3 px-4 py-3.5 min-h-[64px] rounded-2xl bg-[#25D366]/10 hover:bg-[#25D366]/15 dark:bg-[#25D366]/15 dark:hover:bg-[#25D366]/20 active:scale-[0.98] transition-all text-left"
                                style={{ touchAction: "manipulation" }}
                                aria-label="Share via WhatsApp"
                            >
                                <div className="h-12 w-12 rounded-full bg-[#25D366] flex items-center justify-center text-white shrink-0">
                                    <WhatsAppIcon size={24} />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-[14px] font-bold text-slate-800 dark:text-slate-100">
                                        WhatsApp
                                    </p>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                        Tap to send the invite
                                    </p>
                                </div>
                            </button>

                            {/* Telegram — big tap target */}
                            <button
                                onClick={shareOnTelegram}
                                className="w-full flex items-center gap-3 px-4 py-3.5 min-h-[64px] rounded-2xl bg-[#0088cc]/10 hover:bg-[#0088cc]/15 dark:bg-[#0088cc]/15 dark:hover:bg-[#0088cc]/20 active:scale-[0.98] transition-all text-left"
                                style={{ touchAction: "manipulation" }}
                                aria-label="Share via Telegram"
                            >
                                <div className="h-12 w-12 rounded-full bg-[#0088cc] flex items-center justify-center text-white shrink-0">
                                    <TelegramIcon size={24} />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-[14px] font-bold text-slate-800 dark:text-slate-100">
                                        Telegram
                                    </p>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                        Tap to send the invite
                                    </p>
                                </div>
                            </button>

                            {/* More — native share sheet (SMS, email, Slack, etc.) */}
                            <button
                                onClick={shareNative}
                                className="w-full flex items-center gap-3 px-4 py-3.5 min-h-[64px] rounded-2xl bg-slate-100 hover:bg-slate-200/70 dark:bg-white/[0.06] dark:hover:bg-white/[0.1] active:scale-[0.98] transition-all text-left"
                                style={{ touchAction: "manipulation" }}
                                aria-label="More share options"
                            >
                                <div className="h-12 w-12 rounded-full bg-slate-200 dark:bg-white/[0.1] flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0">
                                    <MoreHorizontal size={22} />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-[14px] font-bold text-slate-800 dark:text-slate-100">
                                        More
                                    </p>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                        SMS, email, or copy link
                                    </p>
                                </div>
                            </button>
                        </div>

                        {/* Referral link preview — compact, subtle */}
                        <div className="mt-4">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5 px-1">
                                Your invite link
                            </p>
                            <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-white/[0.06]">
                                <LinkIcon size={14} className="text-slate-400 shrink-0" />
                                <p className="text-[11px] font-mono text-slate-700 dark:text-slate-300 truncate flex-1">
                                    {referralLink}
                                </p>
                                <button
                                    onClick={copyLink}
                                    aria-label="Copy link"
                                    className="shrink-0 h-8 px-3 rounded-lg bg-white dark:bg-white/[0.08] text-slate-700 dark:text-slate-200 text-[11px] font-semibold flex items-center gap-1 active:scale-95 transition-all hover:bg-slate-200 dark:hover:bg-white/[0.12]"
                                    style={{ touchAction: "manipulation" }}
                                >
                                    {copied ? (
                                        <><Check size={11} /> Copied</>
                                    ) : (
                                        <>Copy invite</>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </CenteredModal>
    );
}

// ── Sub-components ─────────────────────────────────────────────

function TabBtn({
    active, onClick, children,
}: { active: boolean; onClick: () => void; children: React.ReactNode }) {
    return (
        <button
            onClick={onClick}
            className={cn(
                "flex-1 h-8 rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-all",
                active
                    ? "bg-white dark:bg-[#161b22] text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            )}
        >
            {children}
        </button>
    );
}

function EmptyHint({ text }: { text: string }) {
    return (
        <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center py-8">
            {text}
        </p>
    );
}

function PersonRow({
    user,
    onPick,
    sameInstitution = false,
}: {
    user: PersonResult & { same_institution?: boolean };
    onPick: (u: PersonResult) => void;
    sameInstitution?: boolean;
}) {
    const [imgFailed, setImgFailed] = useState(false);
    const showImg = !!user.avatar_url && !imgFailed;

    return (
        <button
            onClick={() => onPick(user)}
            className="w-full flex items-center gap-3 px-2.5 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-white/[0.04] active:scale-[0.98] transition-all text-left"
        >
            <Avatar className="h-10 w-10 shrink-0">
                {showImg ? (
                    <img
                        src={user.avatar_url!}
                        alt={user.name}
                        className="h-full w-full object-cover"
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() => setImgFailed(true)}
                    />
                ) : (
                    <AvatarFallback className="bg-gradient-to-br from-emerald-400 to-teal-500 text-white text-xs font-bold">
                        {initials(user.name)}
                    </AvatarFallback>
                )}
            </Avatar>
            <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                    <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {user.name || "Unknown"}
                    </p>
                    {sameInstitution && (
                        <span className="inline-flex items-center gap-0.5 shrink-0 text-[9px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                            <GraduationCap size={10} /> Same
                        </span>
                    )}
                </div>
                <p className="text-[10.5px] text-slate-400 dark:text-slate-500">
                    Tap to message
                </p>
            </div>
        </button>
    );
}