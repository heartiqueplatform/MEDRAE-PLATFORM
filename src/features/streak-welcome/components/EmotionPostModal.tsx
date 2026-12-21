import { memo, useCallback, useState } from "react";
import { WifiOff } from "lucide-react";
import { CenteredModal } from "@/components/ui/CenteredModal";
import { EMOTION_CONFIG } from "../constants";
import type { EmotionType } from "../types";

export const EmotionPostModal = memo(({
    isOpen, isOnline, onClose, onSubmit,
}: {
    isOpen: boolean;
    isOnline: boolean;
    onClose: () => void;
    onSubmit: (message: string, emotion: EmotionType, isAnonymous: boolean) => Promise<void>;
}) => {
    const [message, setMessage] = useState("");
    const [selectedEmotion, setSelectedEmotion] = useState<EmotionType>("motivated");
    const [isAnonymous, setIsAnonymous] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const emotionOptions = Object.entries(EMOTION_CONFIG) as [EmotionType, typeof EMOTION_CONFIG[EmotionType]][];

    const handleSubmit = useCallback(async () => {
        if (!message.trim()) return;
        setIsSubmitting(true);
        try {
            await onSubmit(message.trim(), selectedEmotion, isAnonymous);
            setMessage("");
            onClose();
        } catch (error) {
            console.error("Error posting:", error);
        } finally {
            setIsSubmitting(false);
        }
    }, [message, selectedEmotion, isAnonymous, onSubmit, onClose]);

    return (
        <CenteredModal open={isOpen} onClose={onClose} hideHeader maxWidthClass="max-w-md" maxHeight="90vh">
            <div className="px-5 pb-5">
                {!isOnline && (
                    <div className="mb-3 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 flex items-start gap-2">
                        <WifiOff size={12} className="text-amber-600 mt-0.5 flex-shrink-0" />
                        <p className="text-[10.5px] text-amber-700 dark:text-amber-300 leading-snug">
                            You are offline. This will post automatically when you reconnect.
                        </p>
                    </div>
                )}

                <div className="grid grid-cols-5 gap-1.5 mb-3">
                    {emotionOptions.map(([key, cfg]) => (
                        <button
                            key={key}
                            onClick={() => setSelectedEmotion(key)}
                            className={`p-2 rounded-xl text-center transition-all ${selectedEmotion === key
                                ? "bg-amber-50 dark:bg-amber-950/30 border-2 border-amber-500"
                                : "hover:bg-slate-50 dark:hover:bg-slate-800"
                                }`}
                        >
                            <div className="text-lg leading-none">{cfg.emoji}</div>
                            <div className="text-[8.5px] font-medium text-slate-500 dark:text-slate-400 mt-1 truncate">
                                {cfg.label.slice(0, 4)}
                            </div>
                        </button>
                    ))}
                </div>

                <textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Say it in your own words…"
                    className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-[12.5px] resize-none focus:outline-none focus:ring-2 focus:ring-amber-500 transition-all leading-relaxed"
                    rows={3}
                    maxLength={200}
                />
                <div className="text-right text-[9.5px] text-slate-400 mt-1 tabular-nums">
                    {message.length}/200
                </div>

                <label className="flex items-center gap-2 mt-2 cursor-pointer select-none">
                    <input
                        type="checkbox"
                        checked={isAnonymous}
                        onChange={(e) => setIsAnonymous(e.target.checked)}
                        className="w-3.5 h-3.5 rounded accent-amber-500"
                    />
                    <span className="text-[11.5px] text-slate-600 dark:text-slate-400">
                        Post anonymously
                    </span>
                </label>

                <button
                    onClick={handleSubmit}
                    disabled={!message.trim() || isSubmitting}
                    className="w-full h-10 mt-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold text-[12.5px] transition-colors disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98]"
                >
                    {isSubmitting ? "Posting…" : isOnline ? "Share feeling" : "Save for later"}
                </button>
            </div>
        </CenteredModal>
    );
});
EmotionPostModal.displayName = "EmotionPostModal";