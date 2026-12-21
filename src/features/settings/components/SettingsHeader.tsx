import { ChevronLeft } from "lucide-react";
import { playSound } from "@/lib/soundManager";

export function SettingsHeader({ onBack }: { onBack: () => void }) {
    const handle = () => {
        playSound("tap");
        if (navigator.vibrate) navigator.vibrate(20);
        onBack();
    };
    return (
        <header className="flex-shrink-0 w-full flex items-center gap-3 px-2 py-2.5 sm:py-3 z-30 safe-top">
            <button
                onClick={handle}
                aria-label="Go back"
                className="flex items-center justify-center h-10 w-10 rounded-full bg-muted hover:bg-muted/80 active:scale-95 transition-all touch-manipulation border-0 shadow-none"
            >
                <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0 flex-1">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-foreground truncate">
                    Settings
                </h1>
                <p className="text-[10px] sm:text-[11px] text-muted-foreground truncate">
                    Manage your account and preferences
                </p>
            </div>
        </header>
    );
}