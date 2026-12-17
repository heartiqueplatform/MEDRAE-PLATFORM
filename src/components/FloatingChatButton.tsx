import { useState, useEffect, lazy, Suspense, useCallback, Component, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useDrawer } from "@/contexts/DrawerContext";
import { ChatBubbleIcon } from "@/components/icons/ChatBubbleIcon";
import { haptic } from "@/lib/haptics";

const loadFloatingChat = () => import("@/components/FloatingChat");
const FloatingChat = lazy(loadFloatingChat);

const dispatchChatVisibility = (open: boolean) => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(
        new CustomEvent("chat-overlay-visibility", { detail: { open } })
    );
};

/* ── Error boundary for lazy chunk failures (slow/offline networks) ── */
class ChatErrorBoundary extends Component<
    { children: ReactNode; onRetry: () => void },
    { hasError: boolean }
> {
    constructor(props: { children: ReactNode; onRetry: () => void }) {
        super(props);
        this.state = { hasError: false };
    }
    static getDerivedStateFromError() {
        return { hasError: true };
    }
    componentDidCatch(err: unknown) {
        console.error("[FloatingChat] chunk load failed:", err);
    }
    render() {
        if (this.state.hasError) {
            return (
                <div className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-2xl bg-white dark:bg-[#161b22] p-6 text-center">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                        Chat couldn't load
                    </p>
                    <p className="text-[12px] text-slate-500 dark:text-slate-400">
                        Check your connection and try again.
                    </p>
                    <button
                        onClick={() => {
                            this.setState({ hasError: false });
                            this.props.onRetry();
                        }}
                        className="h-9 px-4 rounded-full bg-blue-600 text-white text-[12px] font-bold active:scale-[0.97] transition-transform"
                        style={{ touchAction: "manipulation" }}
                    >
                        Try again
                    </button>
                </div>
            );
        }
        return this.props.children;
    }
}

interface FloatingChatButtonProps {
    userId: string;
}

export function FloatingChatButton({ userId }: FloatingChatButtonProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);
    const { isOpen: isDrawerOpen } = useDrawer();

    useEffect(() => {
        const handleNewMessage = () => {
            if (!isOpen) setUnreadCount((prev) => prev + 1);
        };
        window.addEventListener("newChatMessage", handleNewMessage as EventListener);
        return () =>
            window.removeEventListener("newChatMessage", handleNewMessage as EventListener);
    }, [isOpen]);

    useEffect(() => {
        const handleEscape = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                setIsOpen(false);
                dispatchChatVisibility(false);
            }
        };
        document.addEventListener("keydown", handleEscape);
        return () => document.removeEventListener("keydown", handleEscape);
    }, []);

    const handleOpen = useCallback(() => {
        haptic(12);
        setIsOpen(true);
        setUnreadCount(0);
        dispatchChatVisibility(true);
        void loadFloatingChat();
    }, []);

    const handleClose = useCallback(() => {
        haptic(12);
        dispatchChatVisibility(false);
        setIsOpen(false);
    }, []);

    // Preload chat chunk when the browser is idle so first open is instant.
    useEffect(() => {
        if (typeof window === "undefined") return;
        const w = window as unknown as {
            requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
            cancelIdleCallback?: (id: number) => void;
        };
        if (typeof w.requestIdleCallback === "function") {
            const id = w.requestIdleCallback(() => void loadFloatingChat(), { timeout: 3000 });
            return () => w.cancelIdleCallback?.(id);
        }
        const t = window.setTimeout(() => void loadFloatingChat(), 2000);
        return () => window.clearTimeout(t);
    }, []);

    // Hide FAB while any full-screen sheet/overlay is open
    const [isSheetOpen, setIsSheetOpen] = useState(false);
    useEffect(() => {
        const onSheet = (e: Event) => {
            const detail = (e as CustomEvent<{ open: boolean }>).detail;
            setIsSheetOpen(!!detail?.open);
        };
        window.addEventListener("sheet-overlay-visibility", onSheet as EventListener);
        return () =>
            window.removeEventListener("sheet-overlay-visibility", onSheet as EventListener);
    }, []);

    if (isDrawerOpen || isSheetOpen) return null;

    return (
        <>
            {/* Trigger — solid blue FAB, matches app primary color */}
            <button
                onClick={handleOpen}
                aria-label="Open chat"
                className={cn(
                    "group fixed right-4 z-[90]",
                    "max-md:bottom-[calc(60px+env(safe-area-inset-bottom,0px)+100px)]",
                    "md:bottom-32 md:right-5",
                    "max-md:w-14 max-md:h-14 max-md:p-0 max-md:rounded-full max-md:justify-center",
                    "md:flex md:items-center md:gap-2 md:rounded-full md:pl-3 md:pr-4 md:py-2.5 md:min-w-[110px] md:justify-center",
                    "bg-blue-600 hover:bg-blue-700",
                    "text-white",
                    "ring-1 ring-blue-500/40 hover:ring-blue-500/60",
                    "dark:bg-blue-600 dark:hover:bg-blue-700",
                    "dark:ring-blue-400/30 dark:hover:ring-blue-400/50",
                    "shadow-lg shadow-blue-600/25",
                    "dark:shadow-blue-900/40",
                    "transition-all duration-300 ease-out",
                    "active:scale-[0.96]",
                    "focus:outline-none focus-visible:ring-2",
                    "focus-visible:ring-white/80 dark:focus-visible:ring-white/70",
                    isOpen && "pointer-events-none scale-0 opacity-0"
                )}
                style={{ touchAction: "manipulation" }}
            >
                <span
                    className={cn(
                        "relative flex items-center justify-center rounded-full",
                        "max-md:w-full max-md:h-full max-md:bg-transparent",
                        "md:w-7 md:h-7 md:bg-white/15",
                        "text-white"
                    )}
                >
                    <ChatBubbleIcon
                        className="w-6 h-6 md:w-4 md:h-4 text-white"
                        strokeWidth={2}
                    />

                    {unreadCount > 0 && (
                        <span
                            className={cn(
                                "absolute -top-1 -right-1 z-10",
                                "flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1",
                                "bg-amber-500 text-[10px] font-bold leading-none text-white",
                                "ring-2 ring-white dark:ring-blue-600"
                            )}
                        >
                            {unreadCount > 9 ? "9+" : unreadCount}
                        </span>
                    )}
                </span>

                <span className="hidden md:inline text-sm font-semibold text-white">
                    Chat
                </span>
            </button>

            {/* Chat panel — mounted only when open */}
            {isOpen && (
                <div
                    className={cn(
                        "fixed z-[100] transition-all duration-300 ease-in-out",
                        "md:bottom-4 md:right-4",
                        "inset-0 md:inset-auto",
                        "opacity-100 pointer-events-auto"
                    )}
                >
                    <ChatErrorBoundary onRetry={() => void loadFloatingChat()}>
                        <Suspense
                            fallback={
                                <div className="flex h-full w-full items-center justify-center rounded-2xl bg-white dark:bg-[#161b22]">
                                    <div className="animate-pulse text-sm text-slate-500 dark:text-slate-400">
                                        Loading chat…
                                    </div>
                                </div>
                            }
                        >
                            <FloatingChat
                                currentUserId={userId}
                                isOpen={isOpen}
                                onClose={handleClose}
                            />
                        </Suspense>
                    </ChatErrorBoundary>
                </div>
            )}
        </>
    );
}