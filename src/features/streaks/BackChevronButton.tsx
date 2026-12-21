// src/features/streaks/BackChevronButton.tsx
import { ChevronLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { playSound } from "@/lib/soundManager";

interface Props {
    /** Optional override — defaults to browser back */
    onBack?: () => void;
    /** "onDark" = white icon on gradient; "onLight" = dark icon on light bg */
    variant?: "onDark" | "onLight";
    /** Icon size, default 20 */
    size?: number;
}

/**
 * Icon-only back button. No label, no header. Paste into the top-left of
 * any card. The app's global header is separate — this is for in-card
 * navigation.
 */
export function BackChevronButton({
    onBack,
    variant = "onLight",
    size = 20,
}: Props) {
    const navigate = useNavigate();

    const handle = () => {
        try { playSound("tap"); } catch { /* no-op */ }
        if (navigator.vibrate) navigator.vibrate(15);
        if (onBack) onBack();
        else navigate(-1);
    };

    const cls =
        variant === "onDark"
            ? "bg-white/15 hover:bg-white/25 text-white"
            : "bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-slate-700 dark:text-slate-200";

    return (
        <button
            type="button"
            onClick={handle}
            aria-label="Go back"
            className={`inline-flex items-center justify-center h-9 w-9 rounded-full transition-colors active:scale-95 ${cls}`}
            style={{ touchAction: "manipulation" }}
        >
            <ChevronLeft size={size} strokeWidth={2.2} />
        </button>
    );
}