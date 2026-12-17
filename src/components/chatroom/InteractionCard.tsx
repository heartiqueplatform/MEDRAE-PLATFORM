// src/components/chatroom/InteractionCard.tsx
import { useState } from "react";
import { Check, Calendar, MapPin, Clock, Sparkles, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import { haptic } from "@/lib/haptics";
import type { PersonalInteraction, InteractionType } from "./types";
import { INTERACTION_CONFIG } from "./interactionConfig";

interface Props {
    interaction: PersonalInteraction;
    currentUserId: string;
    onRespond: (id: number, response: Record<string, unknown>) => void;
    onDismiss?: (id: number) => void;
}

const CARD_ACCENT: Record<InteractionType, string> = {
    question: "from-sky-400 to-blue-500",
    challenge: "from-orange-400 to-red-500",
    appreciate: "from-amber-300 to-yellow-500",
    surprise: "from-fuchsia-400 to-purple-500",
    ask_me: "from-teal-400 to-emerald-500",
    make_a_plan: "from-indigo-400 to-blue-600",
    sedate: "from-pink-300 to-rose-400",
    confess: "from-slate-400 to-gray-600",
    remember: "from-amber-400 to-orange-500",
    cheer_up: "from-lime-400 to-green-500",
    this_or_that: "from-cyan-400 to-sky-500",
};

function fmtTime(iso: string) {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function InteractionCard({
    interaction, currentUserId, onRespond, onDismiss,
}: Props) {
    const [busy, setBusy] = useState(false);
    const [revealed, setRevealed] = useState(interaction.type !== "surprise");

    const cfg = INTERACTION_CONFIG[interaction.type];
    const isMine = interaction.sender_id === currentUserId;
    // SAFETY NET: if the current user did NOT send this interaction, they must
    // be the recipient — regardless of whether `recipient_id` matches the
    // currentUserId (which can fail if currentUserId is stale, or if the
    // recipient_id was written wrong). This guarantees the recipient sees
    // the answer UI on Question / Challenge cards instead of "Waiting…".
    const isRecipient = !isMine;
    const responded = !!interaction.response;
    const accent = CARD_ACCENT[interaction.type] || "from-gray-400 to-gray-600";

    const note = typeof interaction.payload?.note === "string"
        ? interaction.payload.note
        : null;

    // Diagnostic — enable with: window.__DM_DEBUG__ = true
    if (typeof window !== "undefined" && (window as any).__DM_DEBUG__) {
        console.log("[InteractionCard]", {
            type: interaction.type,
            id: interaction.id,
            sender_id: interaction.sender_id,
            recipient_id: interaction.recipient_id,
            currentUserId,
            isMine,
            isRecipient,
            responded,
        });
    }

    const submit = async (response: Record<string, unknown>) => {
        if (busy) return;
        setBusy(true);
        try {
            onRespond(interaction.id, response);
            try { haptic(30); } catch { /* ignore */ }
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className={cn("flex w-full", isMine ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[85%] flex flex-col gap-1", isMine ? "items-end" : "items-start")}>
                <div className="rounded-2xl overflow-hidden bg-white dark:bg-[#161b22] ring-1 ring-gray-100 dark:ring-white/5 w-full">
                    <div className={cn("px-3.5 py-2 flex items-center gap-2 bg-gradient-to-r text-white", accent)}>
                        <span className="text-base leading-none">{cfg.emoji}</span>
                        <span className="text-[11.5px] font-bold tracking-tight flex-1 truncate">
                            {cfg.label}
                        </span>
                        <span className="text-[9.5px] font-medium opacity-80 shrink-0">
                            {fmtTime(interaction.created_at)}
                        </span>
                    </div>

                    <div className="px-3.5 py-3 space-y-2">
                        {interaction.type === "surprise" && !revealed ? (
                            <button
                                onClick={() => { setRevealed(true); try { haptic(20); } catch { } }}
                                className="w-full flex flex-col items-center gap-2 py-4 rounded-xl bg-fuchsia-50 dark:bg-fuchsia-500/10 hover:bg-fuchsia-100 dark:hover:bg-fuchsia-500/15 transition-colors"
                            >
                                <Sparkles size={22} className="text-fuchsia-500" />
                                <span className="text-[12px] font-semibold text-fuchsia-700 dark:text-fuchsia-300">
                                    Tap to reveal
                                </span>
                            </button>
                        ) : (
                            <TypeBody
                                interaction={interaction}
                                isRecipient={isRecipient}
                                responded={responded}
                                busy={busy}
                                note={note}
                                onSubmit={submit}
                            />
                        )}

                        {isMine && !responded && onDismiss && (
                            <div className="flex justify-end pt-1">
                                <button
                                    onClick={() => onDismiss(interaction.id)}
                                    className="text-[10px] font-medium text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                                >
                                    Dismiss
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {isMine && (
                    <span className="text-[9px] font-medium text-gray-400 dark:text-gray-500 px-1">
                        {interaction.status === "responded" ? "Responded"
                            : interaction.status === "dismissed" ? "Dismissed"
                                : interaction.status === "read" ? "Seen"
                                    : interaction.status === "delivered" ? "Delivered"
                                        : "Sent"}
                    </span>
                )}
            </div>
        </div>
    );
}

// ── TYPE-SPECIFIC BODY ─────────────────────────────────────────

interface BodyProps {
    interaction: PersonalInteraction;
    isRecipient: boolean;
    responded: boolean;
    busy: boolean;
    note: string | null;
    onSubmit: (r: Record<string, unknown>) => void;
}

function TypeBody({ interaction, isRecipient, responded, busy, note, onSubmit }: BodyProps) {
    const { type, payload, response } = interaction;

    // ── QUESTION ──────────────────────────────────────────────
    if (type === "question") {
        return (
            <QuestionBody
                payload={payload}
                response={response}
                isRecipient={isRecipient}
                responded={responded}
                busy={busy}
                note={note}
                onSubmit={onSubmit}
            />
        );
    }

    // ── CHALLENGE ─────────────────────────────────────────────
    if (type === "challenge") {
        return (
            <ChallengeBody
                payload={payload}
                response={response}
                isRecipient={isRecipient}
                responded={responded}
                busy={busy}
                note={note}
                onSubmit={onSubmit}
            />
        );
    }

    // ── TEMPLATE-DRIVEN TYPES ─────────────────────────────────
    const payloadTitle = typeof payload?.title === "string" ? payload.title : null;
    const payloadBody = typeof payload?.body === "string" ? payload.body : null;

    const noteBlock = note ? (
        <p className="text-[12.5px] text-gray-700 dark:text-gray-200 italic leading-relaxed">
            "{note}"
        </p>
    ) : null;

    // ── ASK ME ────────────────────────────────────────────────
    if (type === "ask_me") {
        return (
            <div className="space-y-2">
                {payloadTitle && (
                    <p className="text-[11px] font-bold text-teal-600 dark:text-teal-400 uppercase tracking-wider">
                        {payloadTitle}
                    </p>
                )}
                <p className="text-[12.5px] text-gray-800 dark:text-gray-200 leading-relaxed">
                    {payloadBody || "They want you to ask them something."}
                </p>
                {noteBlock}
                {responded ? (
                    <Answered label="Question" value={String((response as any)?.answer ?? "—")} />
                ) : isRecipient ? (
                    <AnswerBox
                        placeholder="Type your question…"
                        busy={busy}
                        onSubmit={(v) => onSubmit({ answer: v })}
                    />
                ) : (
                    <PendingHint text="Waiting for their question…" />
                )}
            </div>
        );
    }

    // ── MAKE A PLAN ───────────────────────────────────────────
    if (type === "make_a_plan") {
        const date = payload?.date as string | undefined;
        const time = payload?.time as string | undefined;
        const location = payload?.location as string | undefined;
        return (
            <div className="space-y-2">
                {payloadTitle && (
                    <p className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                        {payloadTitle}
                    </p>
                )}
                <p className="text-[12.5px] text-gray-800 dark:text-gray-200 leading-relaxed">
                    {payloadBody || note || "Let's make a plan."}
                </p>
                {(date || time || location) && (
                    <div className="space-y-1 text-[11.5px] text-gray-700 dark:text-gray-300">
                        {date && <Detail icon={<Calendar size={12} />} text={date} />}
                        {time && <Detail icon={<Clock size={12} />} text={time} />}
                        {location && <Detail icon={<MapPin size={12} />} text={location} />}
                    </div>
                )}
                {payloadBody && noteBlock}
                {responded ? (
                    <Answered
                        label="Response"
                        value={(response as any)?.accepted ? "Accepted ✓" : "Declined"}
                    />
                ) : isRecipient ? (
                    <div className="flex gap-2">
                        <ActionBtn primary onClick={() => onSubmit({ accepted: true })} disabled={busy}>
                            Accept
                        </ActionBtn>
                        <ActionBtn onClick={() => onSubmit({ accepted: false })} disabled={busy}>
                            Decline
                        </ActionBtn>
                    </div>
                ) : (
                    <PendingHint text="Waiting for their reply…" />
                )}
            </div>
        );
    }

    // ── THIS OR THAT ──────────────────────────────────────────
    if (type === "this_or_that") {
        const optionA = String(payload?.optionA ?? "Option A");
        const optionB = String(payload?.optionB ?? "Option B");
        const chosen = (response as any)?.choice;
        return (
            <div className="space-y-2">
                {payloadTitle && (
                    <p className="text-[11px] font-bold text-cyan-600 dark:text-cyan-400 uppercase tracking-wider">
                        {payloadTitle}
                    </p>
                )}
                {payloadBody && (
                    <p className="text-[12.5px] text-gray-800 dark:text-gray-200 leading-relaxed">
                        {payloadBody}
                    </p>
                )}
                {noteBlock}
                {responded ? (
                    <div className="grid grid-cols-2 gap-2">
                        <Choice option={optionA} chosen={chosen === "A"} />
                        <Choice option={optionB} chosen={chosen === "B"} />
                    </div>
                ) : isRecipient ? (
                    <div className="grid grid-cols-2 gap-2">
                        <ChoiceButton label={optionA} onClick={() => onSubmit({ choice: "A" })} disabled={busy} />
                        <ChoiceButton label={optionB} onClick={() => onSubmit({ choice: "B" })} disabled={busy} />
                    </div>
                ) : (
                    <div className="grid grid-cols-2 gap-2 opacity-70">
                        <Choice option={optionA} chosen={false} />
                        <Choice option={optionB} chosen={false} />
                    </div>
                )}
            </div>
        );
    }

    // ── SIMPLE TYPES (Appreciate, Surprise, Sedate, Confess, Remember, Cheer Up) ──
    return (
        <div className="space-y-2">
            {payloadTitle && (
                <p className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    {payloadTitle}
                </p>
            )}
            <p className="text-[13px] text-gray-800 dark:text-gray-200 leading-relaxed">
                {payloadBody || templateFallback(interaction.type)}
            </p>
            {noteBlock}
            {responded && (
                <Answered
                    label="Response"
                    value={String((response as any)?.note ?? "Seen ✓")}
                />
            )}
        </div>
    );
}

// ── QUESTION BODY ──────────────────────────────────────────────

function QuestionBody({
    payload, response, isRecipient, responded, busy, note, onSubmit,
}: {
    payload: Record<string, unknown>;
    response: Record<string, unknown> | null;
    isRecipient: boolean;
    responded: boolean;
    busy: boolean;
    note: string | null;
    onSubmit: (r: Record<string, unknown>) => void;
}) {
    const [selected, setSelected] = useState<string | null>(null);

    const text = String(payload?.question_text ?? "");
    const opts: Array<{ key: "A" | "B" | "C" | "D"; label: string }> = [
        { key: "A", label: String(payload?.option_a ?? "") },
        { key: "B", label: String(payload?.option_b ?? "") },
        { key: "C", label: String(payload?.option_c ?? "") },
        { key: "D", label: String(payload?.option_d ?? "") },
    ];
    const correct = String(payload?.correct_answer ?? "");
    const explanation = String(payload?.explanation ?? "");
    const recipientAnswer = String((response as any)?.answer ?? "");
    const isCorrect = !!((response as any)?.is_correct);

    if (responded && isRecipient) {
        return (
            <div className="space-y-2">
                <p className="text-[12.5px] text-gray-800 dark:text-gray-200 leading-relaxed">
                    {text}
                </p>
                {note && <p className="text-[11.5px] italic text-gray-600 dark:text-gray-400">"{note}"</p>}
                <div className="space-y-1">
                    {opts.map((o) => {
                        const isRight = o.key === correct;
                        const isPicked = o.key === recipientAnswer;
                        return (
                            <div
                                key={o.key}
                                className={cn(
                                    "px-3 py-2 rounded-lg text-[11.5px] flex items-center gap-2",
                                    isRight
                                        ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold"
                                        : isPicked
                                            ? "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 line-through"
                                            : "bg-gray-50 dark:bg-[#21262d] text-gray-500 dark:text-gray-400"
                                )}
                            >
                                <span className="font-bold w-3">{o.key}</span>
                                <span className="flex-1">{o.label}</span>
                                {isRight && <Check size={12} />}
                            </div>
                        );
                    })}
                </div>
                <div className={cn(
                    "px-3 py-2 rounded-lg text-[11px] font-semibold",
                    isCorrect
                        ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                        : "bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300"
                )}>
                    {isCorrect ? "Correct ✓" : `Not quite — correct answer is ${correct}`}
                </div>
                {explanation && (
                    <p className="text-[11px] text-gray-600 dark:text-gray-400 leading-relaxed">
                        {explanation}
                    </p>
                )}
            </div>
        );
    }
    if (!isRecipient && responded) {
        return (
            <div className="space-y-2">
                <p className="text-[12.5px] text-gray-800 dark:text-gray-200 leading-relaxed">
                    {text}
                </p>
                {note && <p className="text-[11.5px] italic text-gray-600 dark:text-gray-400">"{note}"</p>}
                <div className="space-y-1">
                    {opts.map((o) => {
                        const isRight = o.key === correct;
                        const isPicked = o.key === recipientAnswer;
                        return (
                            <div
                                key={o.key}
                                className={cn(
                                    "px-3 py-2 rounded-lg text-[11.5px] flex items-center gap-2",
                                    // Right answer is highlighted green
                                    isRight
                                        ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold"
                                        : isPicked
                                            ? "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 line-through"
                                            : "bg-gray-50 dark:bg-[#21262d] text-gray-500 dark:text-gray-400"
                                )}
                            >
                                <span className="font-bold w-3">{o.key}</span>
                                <span className="flex-1">{o.label}</span>
                                {isRight && <Check size={12} />}
                                {isPicked && !isRight && <span className="text-[9px] font-bold uppercase">Their pick</span>}
                            </div>
                        );
                    })}
                </div>
                <div className={cn(
                    "px-3 py-2 rounded-lg text-[11px] font-semibold",
                    isCorrect
                        ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                        : "bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300"
                )}>
                    {isCorrect ? "They got it right ✓" : `They picked ${recipientAnswer} — correct answer is ${correct}`}
                </div>
                {explanation && (
                    <div className="rounded-lg bg-gray-50 dark:bg-[#21262d] px-3 py-2">
                        <p className="text-[9.5px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">
                            Explanation
                        </p>
                        <p className="text-[11px] text-gray-700 dark:text-gray-300 leading-relaxed">
                            {explanation}
                        </p>
                    </div>
                )}
            </div>
        );
    }

    if (isRecipient && !responded) {
        return (
            <div className="space-y-2">
                <p className="text-[12.5px] text-gray-800 dark:text-gray-200 leading-relaxed">
                    {text}
                </p>
                {note && <p className="text-[11.5px] italic text-gray-600 dark:text-gray-400">"{note}"</p>}
                <div className="space-y-1">
                    {opts.map((o) => (
                        <button
                            key={o.key}
                            onClick={() => setSelected(o.key)}
                            disabled={busy}
                            className={cn(
                                "w-full text-left px-3 py-2 rounded-lg text-[11.5px] flex items-center gap-2 transition-all",
                                selected === o.key
                                    ? "bg-gray-900 dark:bg-white text-white dark:text-[#161b22] font-semibold"
                                    : "bg-gray-50 dark:bg-[#21262d] text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-[#30363d]"
                            )}
                        >
                            <span className="font-bold w-3">{o.key}</span>
                            <span className="flex-1">{o.label}</span>
                        </button>
                    ))}
                </div>
                <button
                    onClick={() => {
                        if (!selected) return;
                        onSubmit({
                            answer: selected,
                            is_correct: selected === correct,
                        });
                    }}
                    disabled={busy || !selected}
                    className="w-full h-9 rounded-lg bg-gray-800 dark:bg-[#21262d] text-white text-[12px] font-semibold disabled:opacity-50 hover:bg-gray-900 dark:hover:bg-[#30363d] active:scale-95 transition-all"
                >
                    Submit answer
                </button>
            </div>
        );
    }

    return (
        <div className="space-y-2">
            <p className="text-[12.5px] text-gray-800 dark:text-gray-200 leading-relaxed">
                {text}
            </p>
            {note && <p className="text-[11.5px] italic text-gray-600 dark:text-gray-400">"{note}"</p>}
            <PendingHint text="Waiting for their answer…" />
        </div>
    );
}

// ── CHALLENGE BODY ─────────────────────────────────────────────

function ChallengeBody({
    payload, response, isRecipient, responded, busy, note, onSubmit,
}: {
    payload: Record<string, unknown>;
    response: Record<string, unknown> | null;
    isRecipient: boolean;
    responded: boolean;
    busy: boolean;
    note: string | null;
    onSubmit: (r: Record<string, unknown>) => void;
}) {
    const questions = (payload?.questions as Array<{
        id: string;
        question_text: string;
        option_a: string;
        option_b: string;
        option_c: string;
        option_d: string;
        correct_answer: string;
        explanation: string;
    }>) || [];
    const title = String(payload?.title ?? "Friendly challenge");

    const [playing, setPlaying] = useState(false);
    const [current, setCurrent] = useState(0);
    const [answers, setAnswers] = useState<Record<string, string>>({});

    if (responded) {
        const score = Number((response as any)?.score ?? 0);
        return (
            <div className="space-y-2">
                <p className="text-[12.5px] text-gray-800 dark:text-gray-200">
                    {title} — {questions.length} questions
                </p>
                {note && <p className="text-[11.5px] italic text-gray-600 dark:text-gray-400">"{note}"</p>}
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-500/10">
                    <Trophy size={14} className="text-emerald-600 dark:text-emerald-400" />
                    <span className="text-[12px] font-semibold text-emerald-700 dark:text-emerald-300">
                        {isRecipient ? `You scored ${score}/${questions.length}` : `Scored ${score}/${questions.length}`}
                    </span>
                </div>
            </div>
        );
    }

    if (!isRecipient) {
        return (
            <div className="space-y-2">
                <p className="text-[12.5px] text-gray-800 dark:text-gray-200">
                    {title} — {questions.length} questions
                </p>
                {note && <p className="text-[11.5px] italic text-gray-600 dark:text-gray-400">"{note}"</p>}
                <PendingHint text="Waiting for them to accept…" />
            </div>
        );
    }

    if (!playing) {
        return (
            <div className="space-y-2">
                <p className="text-[12.5px] text-gray-800 dark:text-gray-200">
                    {title} — {questions.length} questions
                </p>
                {note && <p className="text-[11.5px] italic text-gray-600 dark:text-gray-400">"{note}"</p>}
                <div className="flex gap-2">
                    <ActionBtn primary onClick={() => setPlaying(true)} disabled={busy}>
                        Accept challenge
                    </ActionBtn>
                    <ActionBtn onClick={() => onSubmit({ accepted: false, score: 0 })} disabled={busy}>
                        Decline
                    </ActionBtn>
                </div>
            </div>
        );
    }

    const q = questions[current];
    if (!q) return <PendingHint text="No questions." />;

    const chosen = answers[q.id];
    const opts: Array<{ key: "A" | "B" | "C" | "D"; label: string }> = [
        { key: "A", label: q.option_a },
        { key: "B", label: q.option_b },
        { key: "C", label: q.option_c },
        { key: "D", label: q.option_d },
    ];

    const next = () => {
        if (!chosen) return;
        if (current + 1 >= questions.length) {
            const score = questions.reduce(
                (acc, qq) => acc + (answers[qq.id] === qq.correct_answer ? 1 : 0),
                0
            );
            onSubmit({ accepted: true, score, total: questions.length });
        } else {
            setCurrent(current + 1);
        }
    };

    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                    Question {current + 1} of {questions.length}
                </p>
                <span className="text-[10px] text-gray-400">
                    {Object.keys(answers).length} answered
                </span>
            </div>
            <p className="text-[12.5px] text-gray-800 dark:text-gray-200 leading-relaxed">
                {q.question_text}
            </p>
            <div className="space-y-1">
                {opts.map((o) => (
                    <button
                        key={o.key}
                        onClick={() => setAnswers((p) => ({ ...p, [q.id]: o.key }))}
                        disabled={busy}
                        className={cn(
                            "w-full text-left px-3 py-2 rounded-lg text-[11.5px] flex items-center gap-2 transition-all",
                            chosen === o.key
                                ? "bg-gray-900 dark:bg-white text-white dark:text-[#161b22] font-semibold"
                                : "bg-gray-50 dark:bg-[#21262d] text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-[#30363d]"
                        )}
                    >
                        <span className="font-bold w-3">{o.key}</span>
                        <span className="flex-1">{o.label}</span>
                    </button>
                ))}
            </div>
            <button
                onClick={next}
                disabled={busy || !chosen}
                className="w-full h-9 rounded-lg bg-gray-800 dark:bg-[#21262d] text-white text-[12px] font-semibold disabled:opacity-50 hover:bg-gray-900 dark:hover:bg-[#30363d] active:scale-95 transition-all"
            >
                {current + 1 >= questions.length ? "Finish" : "Next"}
            </button>
        </div>
    );
}

// ── SMALL PIECES ───────────────────────────────────────────────

function templateFallback(type: InteractionType): string {
    return INTERACTION_CONFIG[type]?.description || "A personal card.";
}

function AnswerBox({
    placeholder, busy, onSubmit,
}: { placeholder: string; busy: boolean; onSubmit: (v: string) => void }) {
    const [val, setVal] = useState("");
    return (
        <div className="flex items-center gap-2">
            <input
                type="text"
                value={val}
                onChange={(e) => setVal(e.target.value)}
                placeholder={placeholder}
                className="flex-1 h-9 px-3 rounded-lg bg-gray-100 dark:bg-[#21262d] text-[12.5px] text-gray-800 dark:text-gray-200 placeholder:text-gray-400 dark:placeholder:text-gray-500 border-0 outline-none focus:ring-2 focus:ring-gray-300 dark:focus:ring-[#30363d]"
                onKeyDown={(e) => {
                    if (e.key === "Enter" && val.trim()) onSubmit(val.trim());
                }}
            />
            <button
                onClick={() => val.trim() && onSubmit(val.trim())}
                disabled={busy || !val.trim()}
                className="h-9 px-3 rounded-lg bg-gray-800 dark:bg-[#21262d] text-white text-[12px] font-semibold disabled:opacity-50 hover:bg-gray-900 dark:hover:bg-[#30363d] active:scale-95 transition-all"
            >
                Send
            </button>
        </div>
    );
}

function ActionBtn({
    children, onClick, disabled, primary,
}: { children: React.ReactNode; onClick: () => void; disabled?: boolean; primary?: boolean }) {
    return (
        <button
            onClick={onClick}
            disabled={disabled}
            className={cn(
                "h-9 px-4 rounded-lg text-[12px] font-semibold flex items-center gap-1.5 disabled:opacity-50 active:scale-95 transition-all",
                primary
                    ? "bg-gray-800 dark:bg-[#21262d] text-white hover:bg-gray-900 dark:hover:bg-[#30363d]"
                    : "bg-gray-100 dark:bg-[#21262d] text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-[#30363d]"
            )}
        >
            {children}
        </button>
    );
}

function ChoiceButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
    return (
        <button
            onClick={onClick}
            disabled={disabled}
            className="h-11 px-3 rounded-xl bg-gray-100 dark:bg-[#21262d] text-[12px] font-semibold text-gray-800 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-[#30363d] active:scale-95 transition-all truncate disabled:opacity-50"
        >
            {label}
        </button>
    );
}

function Choice({ option, chosen }: { option: string; chosen: boolean }) {
    return (
        <div
            className={cn(
                "h-11 px-3 rounded-xl flex items-center justify-center text-[12px] font-semibold truncate",
                chosen
                    ? "bg-emerald-500 text-white ring-2 ring-emerald-300"
                    : "bg-gray-100 dark:bg-[#21262d] text-gray-500 dark:text-gray-400"
            )}
        >
            {chosen && <Check size={14} className="mr-1" />}
            {option}
        </div>
    );
}

function Answered({ label, value }: { label: string; value: string }) {
    return (
        <div className="rounded-lg bg-emerald-50 dark:bg-emerald-500/10 px-3 py-2">
            <p className="text-[9.5px] font-semibold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider mb-0.5">
                {label}
            </p>
            <p className="text-[12.5px] text-gray-800 dark:text-gray-200">
                {value}
            </p>
        </div>
    );
}

function PendingHint({ text }: { text: string }) {
    return (
        <p className="text-[11px] text-gray-400 dark:text-gray-500 italic">
            {text}
        </p>
    );
}

function Detail({ icon, text }: { icon: React.ReactNode; text: string }) {
    return (
        <div className="flex items-center gap-1.5">
            <span className="text-gray-400">{icon}</span>
            <span>{text}</span>
        </div>
    );
}