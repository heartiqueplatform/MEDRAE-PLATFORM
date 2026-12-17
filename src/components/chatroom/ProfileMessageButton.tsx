// src/components/chatroom/ProfileMessageButton.tsx
import { useCallback, useState } from "react";
import { MessageCircle, Send } from "lucide-react";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";

interface Props {
    userId: string;
    name?: string | null;
    avatarUrl?: string | null;
    hidden?: boolean;
    variant?: "pill" | "compact";
    onAfterClick?: () => void;
    className?: string;
}

export default function ProfileMessageButton({
    userId,
    name,
    avatarUrl,
    hidden = false,
    variant = "pill",
    onAfterClick,
    className,
}: Props) {
    const [pressed, setPressed] = useState(false);
    const [sent, setSent] = useState(false);

    const handleClick = useCallback(() => {
        if (!userId) return;
        try { haptic(20); } catch { /* ignore */ }

        setSent(true);
        window.setTimeout(() => setSent(false), 450);

        if (typeof window !== "undefined") {
            const detail = {
                userId,
                name: name || "Chat",
                avatar_url: avatarUrl ?? null,
            };
            // 1. Buffer the request — FloatingChat reads this on mount if it
            //    wasn't yet mounted when the event fired.
            (window as any).__pendingDM = detail;
            // 2. Dispatch the event — FloatingChatButton opens the overlay,
            //    FloatingChat listens for the actual navigation if mounted.
            window.dispatchEvent(new CustomEvent("open-dm-user", { detail }));
        }

        // Let the "Opening…" animation play before the modal closes.
        window.setTimeout(() => {
            onAfterClick?.();
        }, 200);
    }, [userId, name, avatarUrl, onAfterClick]);

    if (hidden || !userId) return null;

    const pressClasses = "transition-transform duration-150 ease-out";

    if (variant === "compact") {
        return (
            <button
                onClick={handleClick}
                onPointerDown={() => setPressed(true)}
                onPointerUp={() => setPressed(false)}
                onPointerLeave={() => setPressed(false)}
                onPointerCancel={() => setPressed(false)}
                className={cn(
                    "h-9 px-4 rounded-lg",
                    sent
                        ? "bg-emerald-600 dark:bg-emerald-500 text-white"
                        : "bg-slate-900 dark:bg-white text-white dark:text-slate-900",
                    "text-[12px] font-bold flex items-center gap-1.5",
                    "hover:opacity-95 active:scale-95",
                    pressClasses,
                    pressed && "scale-[0.94]",
                    className
                )}
                style={{ touchAction: "manipulation" }}
                aria-label="Message this user"
            >
                {sent ? (
                    <Send size={14} className="animate-pulse" />
                ) : (
                    <MessageCircle size={14} />
                )}
                {sent ? "Opening…" : "Message"}
            </button>
        );
    }

    return (
        <button
            onClick={handleClick}
            onPointerDown={() => setPressed(true)}
            onPointerUp={() => setPressed(false)}
            onPointerLeave={() => setPressed(false)}
            onPointerCancel={() => setPressed(false)}
            className={cn(
                "h-10 px-5 rounded-xl",
                sent
                    ? "bg-emerald-600 dark:bg-emerald-500 text-white hover:bg-emerald-700 dark:hover:bg-emerald-600"
                    : "bg-slate-100 dark:bg-white/[0.06] text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-white/[0.1]",
                "active:scale-95",
                pressClasses,
                pressed && "scale-[0.94]",
                "text-[12px] font-bold flex items-center gap-1.5",
                className
            )}
            style={{ touchAction: "manipulation" }}
            aria-label="Message this user"
        >
            {sent ? (
                <Send size={14} className="animate-pulse" />
            ) : (
                <MessageCircle size={14} />
            )}
            {sent ? "Opening…" : "Message"}
        </button>
    );
}