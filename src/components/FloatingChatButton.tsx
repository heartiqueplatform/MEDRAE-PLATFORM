// src/components/FloatingChatButton.tsx
import {
    useState, useEffect, lazy, Suspense, useCallback,
    Component, type ReactNode,
} from "react";
import { useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { useDrawer } from "@/contexts/DrawerContext";
import { ChatBubbleIcon } from "@/components/icons/ChatBubbleIcon";
import { haptic } from "@/lib/haptics";
import { useUnreadDMCount } from "@/components/chatroom/useUnreadDMCount";

/* ── lazy chunk with offline-safe preload ─────────────────── */
const loadFloatingChat = () =>
    import("@/components/FloatingChat").catch((err) => {
        // Chunk not cached + offline → don't crash the tree.
        console.warn("[FloatingChat] chunk load failed:", err);
        throw err; // still let ErrorBoundary handle the *open* case
    });

const FloatingChat = lazy(loadFloatingChat);

/* Safe preload: never let a rejected import bubble as unhandled. */
const preloadFloatingChat = () => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    void loadFloatingChat().catch(() => { /* handled on open */ });
};

const HIDE_FAB_ROUTES = [
    "/survival-hub/housing",
    "/survival-hub/placements",
    "/survival-hub/hospitals",
];

const dispatchChatVisibility = (open: boolean) => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(
        new CustomEvent("chat-overlay-visibility", { detail: { open } })
    );
};

const softTap = () => {
    try { haptic(6); } catch { /* ignore */ }
};

function isOffline(): boolean {
    return typeof navigator !== "undefined" && navigator.onLine === false;
}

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
            const offline = isOffline();
            return (
                <div className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-2xl bg-white dark:bg-[#161b22] p-6 text-center">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {offline ? "You're offline" : "Chat couldn't load"}
                    </p>
                    <p className="text-[12px] text-slate-500 dark:text-slate-400">
                        {offline
                            ? "Connect to the internet to open chat. It'll work once loaded."
                            : "Check your connection and try again."}
                    </p>
                    <button
                        onClick={() => {
                            if (isOffline()) return;
                            this.setState({ hasError: false });
                            this.props.onRetry();
                        }}
                        disabled={offline}
                        className="h-9 px-4 rounded-full bg-blue-600 text-white text-[12px] font-bold active:scale-[0.97] transition-transform disabled:opacity-40 disabled:cursor-not-allowed"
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

function ChatLoadingSkeleton() {
    return (
        <div className="flex flex-col h-full w-full bg-white dark:bg-[#161b22] overflow-hidden">
            <div className="shrink-0 px-4 pt-4 pb-3 flex items-center justify-between gap-2">
                <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                    <div className="h-4 w-40 rounded bg-gray-100 dark:bg-[#21262d] animate-pulse" />
                    <div className="h-2.5 w-28 rounded bg-gray-100 dark:bg-[#21262d] animate-pulse" />
                </div>
                <div className="h-8 w-8 rounded-lg bg-gray-100 dark:bg-[#21262d] animate-pulse shrink-0" />
            </div>

            <div className="shrink-0 px-3 pb-2">
                <div className="h-9 w-full rounded-lg bg-gray-100 dark:bg-[#21262d] animate-pulse" />
            </div>

            <div className="shrink-0 px-3 pb-2 flex items-center gap-1.5">
                <div className="h-8 w-20 rounded-full bg-gray-100 dark:bg-[#21262d] animate-pulse" />
                <div className="h-8 w-16 rounded-full bg-gray-100 dark:bg-[#21262d] animate-pulse" />
                <div className="h-8 w-14 rounded-full bg-gray-100 dark:bg-[#21262d] animate-pulse" />
            </div>

            <div className="flex-1 overflow-hidden px-2 pt-1">
                <div className="space-y-1">
                    {Array.from({ length: 12 }).map((_, i) => (
                        <div
                            key={i}
                            className="flex items-center gap-3 px-2.5 h-16 animate-pulse"
                            style={{
                                animationDelay: `${(i % 8) * 60}ms`,
                                opacity: Math.max(0.25, 1 - i * 0.07),
                            }}
                        >
                            <div className="h-12 w-12 rounded-full bg-gray-100 dark:bg-[#21262d] shrink-0" />
                            <div className="flex-1 min-w-0 space-y-2">
                                <div className="h-3 rounded bg-gray-100 dark:bg-[#21262d] w-1/3" />
                                <div className="h-2.5 rounded bg-gray-100 dark:bg-[#21262d] w-2/3" />
                            </div>
                            <div className="h-2.5 w-8 rounded bg-gray-100 dark:bg-[#21262d] shrink-0" />
                        </div>
                    ))}
                </div>
            </div>

            <div className="shrink-0 py-2.5 flex justify-center bg-gray-50 dark:bg-[#21262d]/50">
                <div className="h-2 w-24 rounded bg-gray-100 dark:bg-[#21262d] animate-pulse" />
            </div>
        </div>
    );
}

interface FloatingChatButtonProps {
    userId: string;
}

export function FloatingChatButton({ userId }: FloatingChatButtonProps) {
    const [isOpen, setIsOpen] = useState(false);
    const { isOpen: isDrawerOpen } = useDrawer();
    const unreadCount = useUnreadDMCount(userId);
    const location = useLocation();

    const shouldHideFab = HIDE_FAB_ROUTES.some((r) =>
        location.pathname === r || location.pathname.startsWith(r + "/")
    );

    useEffect(() => {
        const handleEscape = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                setIsOpen(false);
                dispatchChatVisibility(false);
                window.dispatchEvent(new CustomEvent("chat-reads-updated"));
            }
        };
        document.addEventListener("keydown", handleEscape);
        return () => document.removeEventListener("keydown", handleEscape);
    }, []);

    const handleOpen = useCallback(() => {
        softTap();
        setIsOpen(true);
        dispatchChatVisibility(true);
        preloadFloatingChat();
    }, []);

    const handleClose = useCallback(() => {
        softTap();
        dispatchChatVisibility(false);
        setIsOpen(false);
        window.setTimeout(() => {
            window.dispatchEvent(new CustomEvent("chat-reads-updated"));
        }, 400);
    }, []);

    // Idle preload — never fire when offline (chunk can't be fetched anyway).
    useEffect(() => {
        if (typeof window === "undefined") return;
        if (isOffline()) return;

        const w = window as unknown as {
            requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
            cancelIdleCallback?: (id: number) => void;
        };
        if (typeof w.requestIdleCallback === "function") {
            const id = w.requestIdleCallback(() => preloadFloatingChat(), { timeout: 3000 });
            return () => w.cancelIdleCallback?.(id);
        }
        const t = window.setTimeout(() => preloadFloatingChat(), 2000);
        return () => window.clearTimeout(t);
    }, []);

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

    useEffect(() => {
        const onOpenDM = () => {
            setIsOpen(true);
            dispatchChatVisibility(true);
            preloadFloatingChat();
        };
        window.addEventListener("open-dm-user", onOpenDM);
        return () => window.removeEventListener("open-dm-user", onOpenDM);
    }, []);

    if (isDrawerOpen || isSheetOpen) return null;

    return (
        <>
            {!shouldHideFab && (
                <button
                    onClick={handleOpen}
                    onPointerEnter={preloadFloatingChat}
                    onTouchStart={preloadFloatingChat}
                    aria-label={
                        unreadCount > 0
                            ? `Open chat (${unreadCount} unread)`
                            : "Open chat"
                    }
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
                                {unreadCount > 99 ? "99+" : unreadCount > 9 ? "9+" : unreadCount}
                            </span>
                        )}
                    </span>

                    <span className="hidden md:inline text-sm font-semibold text-white">
                        Chat
                    </span>
                </button>
            )}

            {isOpen && (
                <div
                    className={cn(
                        "fixed z-[100] transition-all duration-300 ease-in-out",
                        "md:bottom-4 md:right-4",
                        "inset-0 md:inset-auto",
                        "opacity-100 pointer-events-auto"
                    )}
                >
                    <ChatErrorBoundary onRetry={() => preloadFloatingChat()}>
                        <Suspense fallback={<ChatLoadingSkeleton />}>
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