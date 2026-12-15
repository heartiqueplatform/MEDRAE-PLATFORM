// src/pages/last-minute/gate/GatePaperContent.tsx
//
// The main content: cover image (CoverImage), header block, creator row
// (UserAvatar), engagement strip, access banner, checkout (M-Pesa + tokens),
// free paper CTA.

import { useState, useEffect, useRef } from "react";
import {
    Lock, Unlock, Coins, Smartphone, Loader2, AlertCircle,
    BookOpen, ShieldCheck, Zap, CheckCircle2, Clock, Flame,
    Eye, Star, Bookmark, Share2, Crown,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { playSound } from "@/lib/soundManager";
import { UserAvatar } from "@/components/ui/Avatar";
import type { Paper, Access, Creator } from "./gateTypes";
import { fmt } from "./gateTypes";

// ── CoverImage — replaces DOM-mutating onError with React state ──
function CoverImage({ src, alt }: { src?: string | null; alt: string }) {
    const [failed, setFailed] = useState(false);
    useEffect(() => { setFailed(false); }, [src]);

    if (!src || failed) return null; // hide cover when missing/failed (matches original behavior)
    return (
        <img
            src={src}
            alt={alt}
            onError={() => setFailed(true)}
            className="h-full w-full object-cover"
        />
    );
}

interface Props {
    paper: Paper;
    creator: Creator;
    access: Access;
    bookmarked: boolean;
    myRating: number;
    tokens: number;
    phone: string;
    busy: boolean;
    msg: { kind: "ok" | "err"; text: string } | null;
    onPhoneChange: (v: string) => void;
    onPay: () => void;
    onRedeemTokens: () => void;
    onToggleBookmark: () => void;
    onRate: (n: number) => void;
    onShare: () => void;
    onOpenReader: () => void;
    onOpenCreator: () => void;
}

export function GatePaperContent({
    paper, creator, access, bookmarked, myRating, tokens, phone, busy, msg,
    onPhoneChange, onPay, onRedeemTokens, onToggleBookmark, onRate, onShare,
    onOpenReader, onOpenCreator,
}: Props) {
    const dayLeft = access?.expires_at
        ? Math.max(0, Math.ceil((new Date(access.expires_at).getTime() - Date.now()) / 86400000))
        : 0;
    const isEntitled = !!access?.is_entitled;
    const isSubscribed = !!access?.has_subscription;

    return (
        <>
            {paper.cover_image_url && (
                <div className="relative w-full aspect-[16/9] sm:rounded-2xl overflow-hidden bg-muted">
                    <CoverImage src={paper.cover_image_url} alt={paper.title} />
                    {paper.urgency_label && (
                        <div className="absolute top-3 left-3 bg-rose-600 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow-md flex items-center gap-1">
                            <Flame className="w-3 h-3" /> {paper.urgency_label}
                        </div>
                    )}
                    {isEntitled && (
                        <div className="absolute top-3 right-3 bg-emerald-600 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow-md flex items-center gap-1">
                            <Unlock className="w-3 h-3" /> Unlocked
                        </div>
                    )}
                </div>
            )}

            {/* Header block */}
            <section className="px-4 sm:px-0 pt-4 pb-3 sm:py-5">
                {!paper.cover_image_url && paper.urgency_label && (
                    <div className="inline-flex items-center gap-1 mb-2 text-rose-600 dark:text-rose-400">
                        <Flame className="h-3 w-3" />
                        <span className="text-[10px] font-black uppercase tracking-[0.14em]">
                            {paper.urgency_label}
                        </span>
                    </div>
                )}

                <h2 className="text-[22px] sm:text-3xl font-black leading-[1.15] tracking-tight">
                    {paper.title}
                </h2>

                {creator.name && paper?.created_by && (
                    <button
                        type="button"
                        onClick={onOpenCreator}
                        className="mt-2 flex items-center gap-2 group active:scale-[0.97] transition-transform"
                        aria-label={`View ${creator.name}'s profile`}
                    >
                        <UserAvatar
                            src={creator.avatar}
                            name={creator.name}
                            size="xs"
                            className="!w-6 !h-6 ring-1 ring-border/40 shrink-0"
                        />
                        <span className="text-[11px] sm:text-xs text-muted-foreground group-active:text-foreground/80 transition-colors">
                            by{" "}
                            <span className="font-semibold text-foreground/80 underline-offset-2 group-hover:underline">
                                {creator.name}
                            </span>
                            {creator.role && (
                                <span className="ml-1.5 text-[9px] uppercase tracking-wider text-muted-foreground/70 font-bold">
                                    · {creator.role}
                                </span>
                            )}
                        </span>
                    </button>
                )}

                {(paper.tagline || paper.description) && (
                    <p className="mt-2 text-[13px] sm:text-sm text-muted-foreground leading-relaxed">
                        {paper.tagline || paper.description}
                    </p>
                )}

                <div className="mt-3 flex items-center gap-3 text-[11px] text-muted-foreground flex-wrap">
                    <span className="inline-flex items-center gap-1">
                        <BookOpen className="h-3 w-3" /> {paper.question_count} Qs
                    </span>
                    <span className="h-1 w-1 rounded-full bg-border" />
                    <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {paper.duration_days}d access
                    </span>
                    <span className="h-1 w-1 rounded-full bg-border" />
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <ShieldCheck className="h-3 w-3" /> In-app only
                    </span>
                </div>
            </section>

            {/* Engagement strip */}
            <section className="px-4 sm:px-0 py-2 flex items-center gap-2 border-y border-gray-100 dark:border-gray-800">
                <div className="flex items-center gap-1 flex-wrap text-[11px] text-muted-foreground flex-1">
                    {paper.opens_count > 0 && (
                        <span className="inline-flex items-center gap-1 mr-2">
                            <Eye className="h-3 w-3" /> {fmt(paper.opens_count)} opened
                        </span>
                    )}
                    {paper.rating_count > 0 && (
                        <span className="inline-flex items-center gap-1 mr-2">
                            <Star size={11} fill="currentColor" className="text-amber-500" />
                            <span className="font-semibold text-foreground">{paper.rating_avg.toFixed(1)}</span>
                            <span>({paper.rating_count})</span>
                        </span>
                    )}
                    {paper.bookmarks_count > 0 && (
                        <span className="inline-flex items-center gap-1 mr-2">
                            <Bookmark size={11} /> {fmt(paper.bookmarks_count)}
                        </span>
                    )}
                </div>

                <button
                    onClick={onToggleBookmark}
                    className={cn(
                        "flex items-center justify-center h-9 w-9 rounded-lg transition-colors touch-manipulation active:scale-95",
                        bookmarked
                            ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30"
                            : "text-muted-foreground hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                    )}
                    aria-label={bookmarked ? "Remove bookmark" : "Bookmark"}
                >
                    <Bookmark size={16} fill={bookmarked ? "currentColor" : "none"} />
                </button>

                <div className="flex items-center">
                    {[1, 2, 3, 4, 5].map((n) => {
                        const filled = myRating >= n;
                        return (
                            <button
                                key={n}
                                onClick={() => onRate(n)}
                                className="flex items-center justify-center h-9 w-5 transition-transform hover:scale-110 active:scale-95 touch-manipulation"
                                aria-label={`Rate ${n}`}
                            >
                                <Star
                                    size={14}
                                    fill={filled ? "currentColor" : "none"}
                                    strokeWidth={1.75}
                                    className={filled ? "text-amber-500" : "text-gray-300 dark:text-gray-600"}
                                />
                            </button>
                        );
                    })}
                </div>

                <button
                    onClick={onShare}
                    className="flex items-center justify-center h-9 w-9 rounded-lg text-muted-foreground hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors touch-manipulation active:scale-95"
                    aria-label="Share"
                >
                    <Share2 size={16} />
                </button>
            </section>

            {/* Entitled banner */}
            {isEntitled && (
                <section className="px-4 sm:px-0 py-5">
                    <div className="flex items-start gap-3">
                        <div className={cn(
                            "shrink-0 h-10 w-10 rounded-full flex items-center justify-center",
                            isSubscribed ? "bg-amber-500/15" : "bg-emerald-500/15"
                        )}>
                            {isSubscribed ? (
                                <Crown className="h-5 w-5 text-amber-500" />
                            ) : (
                                <Unlock className="h-5 w-5 text-emerald-500" />
                            )}
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="font-bold">
                                {isSubscribed ? "Included in your subscription" : "You have access"}
                            </p>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                {isSubscribed ? (
                                    <>
                                        Every Last Minute paper is yours while your plan is active
                                        {dayLeft > 0 && (
                                            <>
                                                {" · "}
                                                <strong className="text-amber-500">
                                                    {dayLeft} day{dayLeft === 1 ? "" : "s"} left on plan
                                                </strong>
                                            </>
                                        )}
                                        .
                                    </>
                                ) : (
                                    <>
                                        Valid for another{" "}
                                        <strong className="text-emerald-500">
                                            {dayLeft} day{dayLeft === 1 ? "" : "s"}
                                        </strong>
                                        . After that, the paper locks again.
                                    </>
                                )}
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onOpenReader}
                        className={cn(
                            "mt-4 w-full h-12 rounded-xl text-white text-sm font-bold active:scale-[0.99] transition-all flex items-center justify-center gap-2",
                            isSubscribed ? "bg-amber-600 hover:bg-amber-700" : "bg-emerald-600 hover:bg-emerald-700"
                        )}
                    >
                        <BookOpen className="h-4 w-4" /> Open paper
                    </button>
                </section>
            )}

            {/* Checkout */}
            {!isEntitled && paper.access_type !== "free" && (
                <section className="px-4 sm:px-0 py-4 space-y-5">
                    {(paper.access_type === "paid" || paper.access_type === "mixed") && (
                        <>
                            <div>
                                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-primary mb-1">
                                    Pay with M-Pesa
                                </p>
                                <div className="flex items-baseline gap-2 flex-wrap">
                                    <span className="text-3xl font-black tracking-tight tabular-nums">
                                        KSh {paper.price_kes.toLocaleString()}
                                    </span>
                                    <span className="text-xs font-medium text-muted-foreground">
                                        one-time · {paper.duration_days} days
                                    </span>
                                </div>
                                <p className="mt-1.5 text-[11px] text-muted-foreground leading-relaxed">
                                    No subscription. No renewal. Locked to your account.
                                </p>
                            </div>

                            <div>
                                <label
                                    htmlFor="phone"
                                    className="text-[10px] font-black uppercase tracking-wider text-muted-foreground"
                                >
                                    M-Pesa number
                                </label>
                                <div className="relative mt-1">
                                    <Smartphone className="absolute left-0 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                                    <input
                                        id="phone"
                                        type="tel"
                                        value={phone}
                                        onChange={(e) => onPhoneChange(e.target.value)}
                                        placeholder="0712 345 678"
                                        inputMode="numeric"
                                        className="w-full h-11 pl-7 pr-2 bg-transparent border-0 border-b border-border focus:border-foreground outline-none text-sm font-medium placeholder:text-muted-foreground/60 transition-colors"
                                    />
                                </div>
                            </div>

                            <button
                                onClick={onPay}
                                disabled={busy}
                                className="w-full h-12 rounded-xl bg-primary text-primary-foreground text-sm font-bold
                                    hover:opacity-90 active:scale-[0.99] disabled:opacity-50 transition-all
                                    flex items-center justify-center gap-2"
                            >
                                {busy ? (
                                    <><Loader2 className="h-4 w-4 animate-spin" /> Waiting for M-Pesa…</>
                                ) : (
                                    <><Lock className="h-4 w-4" /> Pay KSh {paper.price_kes.toLocaleString()}</>
                                )}
                            </button>
                        </>
                    )}

                    {(paper.access_type === "token" || paper.access_type === "mixed") && (
                        <div className={paper.access_type === "mixed" ? "pt-4 border-t border-gray-100 dark:border-gray-800" : ""}>
                            <div className="flex items-center justify-between mb-2">
                                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                                    Or spend tokens
                                </p>
                                <span className="text-[11px] text-muted-foreground">
                                    Balance <strong className="text-amber-500 tabular-nums">{tokens}</strong>
                                </span>
                            </div>
                            <button
                                onClick={onRedeemTokens}
                                disabled={busy || tokens < paper.token_cost}
                                className="w-full h-12 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-sm font-bold
                                    hover:bg-amber-500/15 active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed transition-all
                                    flex items-center justify-center gap-2"
                            >
                                <Coins className="h-4 w-4" />
                                Redeem {paper.token_cost} tokens
                            </button>
                            {tokens < paper.token_cost && (
                                <p className="mt-2 text-[11px] text-muted-foreground text-center">
                                    You need {paper.token_cost - tokens} more tokens. Earn them by finishing quizzes.
                                </p>
                            )}
                        </div>
                    )}

                    {msg && (
                        <div
                            className={cn(
                                "rounded-xl border px-3.5 py-3 text-xs flex items-start gap-2",
                                msg.kind === "ok"
                                    ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400"
                                    : "border-rose-500/30 bg-rose-500/5 text-rose-700 dark:text-rose-400"
                            )}
                        >
                            {msg.kind === "ok"
                                ? <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                                : <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />}
                            <span className="leading-relaxed">{msg.text}</span>
                        </div>
                    )}

                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground pt-1">
                        <span className="inline-flex items-center gap-1.5">
                            <ShieldCheck className="h-3.5 w-3.5" /> Secured by Safaricom
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <Zap className="h-3.5 w-3.5" /> Instant unlock
                        </span>
                    </div>
                </section>
            )}

            {/* Free paper */}
            {!isEntitled && paper.access_type === "free" && (
                <section className="px-4 sm:px-0 py-5">
                    <button
                        onClick={onOpenReader}
                        className="w-full h-12 rounded-xl bg-primary text-primary-foreground text-sm font-bold
                            hover:opacity-90 active:scale-[0.99] transition-all flex items-center justify-center gap-2"
                    >
                        <Unlock className="h-4 w-4" /> Start free paper
                    </button>
                </section>
            )}

            <p className="mt-6 mb-2 px-4 sm:px-0 text-[11px] text-muted-foreground text-center leading-relaxed">
                Locks automatically when the window ends. No auto-renewal.
                No download. Access stays yours alone.
            </p>
        </>
    );
}