// src/features/medtube/MedTubeShell.tsx
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Play, ChevronLeft, Menu, X } from "lucide-react";
import {
    Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { ALL_TABS } from "./constants";
import type { CategoryTab, Video } from "./types";
import { useEdgeSwipe } from "./useEdgeSwipe";
import { useConnectivity } from "@/context/ConnectivityContext";
import OfflineLottie from "@/components/OfflineLottie";
// ── widths ────────────────────────────────────────────────────
const RAIL_W = 56;   // collapsed (icon only)
const EXPANDED_W = 220; // expanded on hover
const HEADER_H = 56;    // matches TopBar height (approx)

interface SidebarProps {
    activeTab: string;
    onSelectCategory: (id: string) => void;
    onResetClick: () => void;
    onSyncClick: () => void;
    syncing: boolean;
}

// ─── Sidebar content — reused by rail + mobile drawer ─────────
function SidebarBody({
    activeTab,
    onSelectCategory,
    onResetClick,
    onSyncClick,
    syncing,
    expanded,
}: SidebarProps & { expanded: boolean }) {
    return (
        <div className="flex flex-col h-full">
            <div
                className={`px-3 py-3 overflow-hidden transition-opacity ${expanded ? "opacity-100" : "opacity-0"
                    }`}
            >
                <p className="text-[10px] uppercase tracking-widest text-gh-l-muted dark:text-gh-muted whitespace-nowrap">
                    Browse
                </p>
            </div>
            <nav className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden custom-scrollbar p-2 space-y-0.5">
                {ALL_TABS.map((c: CategoryTab) => {
                    const Icon = c.icon;
                    const isActive = activeTab === c.id;
                    return (
                        <button
                            key={c.id}
                            onClick={() => onSelectCategory(c.id)}
                            title={!expanded ? c.name : undefined}
                            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left ${isActive
                                ? "bg-primary text-primary-foreground"
                                : "text-gh-l-text/80 dark:text-gh-text/80 hover:bg-gh-l-hover dark:hover:bg-gh-hover hover:text-gh-l-text dark:hover:text-gh-text"
                                }`}
                        >
                            <Icon className="h-4 w-4 shrink-0" />
                            <span
                                className={`truncate transition-opacity ${expanded ? "opacity-100" : "opacity-0 pointer-events-none"
                                    }`}
                            >
                                {c.name}
                            </span>
                        </button>
                    );
                })}
            </nav>
            <div className="p-2 space-y-1 overflow-hidden">
                <button
                    onClick={onResetClick}
                    title={!expanded ? "Reset watch history" : undefined}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-gh-l-text/70 dark:text-gh-text/70 hover:bg-gh-l-hover dark:hover:bg-gh-hover hover:text-gh-l-text dark:hover:text-gh-text transition-colors text-left whitespace-nowrap"
                >
                    <span className="h-4 w-4 shrink-0 flex items-center justify-center">
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            className="h-4 w-4"
                        >
                            <path d="M3 12a9 9 0 1 0 3-6.7" />
                            <path d="M3 4v5h5" />
                        </svg>
                    </span>
                    <span
                        className={`truncate transition-opacity ${expanded ? "opacity-100" : "opacity-0 pointer-events-none"
                            }`}
                    >
                        Reset watch history
                    </span>
                </button>
                <button
                    onClick={onSyncClick}
                    disabled={syncing}
                    title={!expanded ? "Sync YouTube" : undefined}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-gh-l-text/70 dark:text-gh-text/70 hover:bg-gh-l-hover dark:hover:bg-gh-hover hover:text-gh-l-text dark:hover:text-gh-text transition-colors text-left disabled:opacity-50 whitespace-nowrap"
                >
                    <span className="h-4 w-4 shrink-0 flex items-center justify-center">
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            className="h-4 w-4"
                        >
                            <path d="M21 12a9 9 0 1 1-3-6.7" />
                            <path d="M21 4v5h-5" />
                        </svg>
                    </span>
                    <span
                        className={`truncate transition-opacity ${expanded ? "opacity-100" : "opacity-0 pointer-events-none"
                            }`}
                    >
                        {syncing ? "Syncing…" : "Sync YouTube"}
                    </span>
                </button>
            </div>
        </div>
    );
}

export function MedTubeWelcome({ onBack }: { onBack: () => void }) {
    const { isOnline } = useConnectivity();

    return (
        <div className="fixed inset-0 flex flex-col bg-gh-l-canvas dark:bg-gh-canvas">
            {/* Back to home — always available, even offline */}
            <header className="shrink-0 flex items-center px-3 md:px-5 py-2.5 md:py-3">
                <button
                    onClick={onBack}
                    aria-label="Back to home"
                    className="p-2 -ml-1 rounded-full hover:bg-gh-l-hover dark:hover:bg-gh-hover transition-colors flex items-center gap-1.5"
                >
                    <ChevronLeft className="h-5 w-5 text-gh-l-text dark:text-gh-text" />
                    <span className="text-sm font-medium text-gh-l-text dark:text-gh-text">
                        Home
                    </span>
                </button>
            </header>

            <div className="flex-1 flex items-center justify-center px-6">
                <div className="flex flex-col items-center justify-center text-center max-w-md">
                    {isOnline ? (
                        <>
                            <div className="w-16 h-16 rounded-2xl bg-primary/15 flex items-center justify-center mb-5">
                                <Play className="w-8 h-8 text-primary" fill="currentColor" />
                            </div>
                            <h2 className="text-2xl tracking-tight text-gh-l-text dark:text-gh-text mb-2">
                                Welcome to Medrae MedTube
                            </h2>
                        </>
                    ) : (
                        <>
                            <div className="w-40 h-40 sm:w-52 sm:h-52">
                                <OfflineLottie />
                            </div>
                            <h2 className="mt-4 text-xl tracking-tight text-gh-l-text dark:text-gh-text">
                                You're offline
                            </h2>
                            <p className="mt-1 text-sm text-gh-l-muted dark:text-gh-muted max-w-xs">
                                MedTube needs a connection to load videos. Come back when you're online.
                            </p>
                        </>
                    )}

                    <Button
                        onClick={onBack}
                        className="mt-6 h-10 px-5 rounded-xl font-semibold border-0 shadow-none"
                    >
                        Back to Home
                    </Button>
                </div>
            </div>
        </div>
    );
}

interface TopBarProps {
    watchingVideo: Video | null;
    onBack: () => void;
    onOpenDrawer: () => void;
    totalCount: number;
    syncing: boolean;
    onSync: () => void;
    showUploadForm: boolean;
    onToggleUpload: () => void;
}

function TopBar({
    watchingVideo,
    onBack,
    onOpenDrawer,
    totalCount,
    syncing,
    onSync,
    showUploadForm,
    onToggleUpload,
}: TopBarProps) {
    return (
        <header className="shrink-0 flex items-center justify-between gap-2 px-3 md:px-5 py-2.5 md:py-3 z-30">
            <div className="flex items-center gap-1">
                <button
                    onClick={onBack}
                    aria-label="Back"
                    className="p-2 -ml-1 rounded-full hover:bg-gh-l-hover dark:hover:bg-gh-hover transition-colors"
                >
                    <ChevronLeft className="h-5 w-5 text-gh-l-text dark:text-gh-text" />
                </button>
                {!watchingVideo && (
                    <button
                        onClick={onOpenDrawer}
                        aria-label="Open categories"
                        className="xl:hidden p-2 rounded-full hover:bg-gh-l-hover dark:hover:bg-gh-hover transition-colors"
                    >
                        <Menu className="h-5 w-5 text-gh-l-text dark:text-gh-text" />
                    </button>
                )}
            </div>

            <div className="min-w-0 flex-1 flex flex-col items-center">
                <h1 className="text-sm md:text-base tracking-tight text-gh-l-text dark:text-gh-text leading-none">
                    Medrae MedTube
                </h1>
                <span className="text-[9px] md:text-[10px] font-semibold text-gh-l-muted dark:text-gh-muted tracking-widest mt-0.5 truncate max-w-[60vw]">
                    {watchingVideo
                        ? watchingVideo.uploader
                        : totalCount > 0
                            ? `${totalCount} videos`
                            : "Educational library"}
                </span>
            </div>

            <div className="flex items-center gap-1.5">
                {!watchingVideo && (
                    <>
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={onSync}
                            disabled={syncing}
                            className="h-9 px-3 text-xs font-semibold border-0 shadow-none text-gh-l-muted dark:text-gh-muted hover:text-gh-l-text dark:hover:text-gh-text"
                        >
                            {syncing ? "Syncing…" : "Sync"}
                        </Button>
                        <Button
                            size="sm"
                            onClick={onToggleUpload}
                            className="h-9 px-3 text-xs font-semibold border-0 shadow-none"
                        >
                            {showUploadForm ? "Cancel" : "Add"}
                        </Button>
                    </>
                )}
            </div>
        </header>
    );
}

interface DrawerProps extends SidebarProps {
    open: boolean;
    onClose: () => void;
}

function MobileDrawer({
    open,
    onClose,
    activeTab,
    onSelectCategory,
    onResetClick,
    onSyncClick,
    syncing,
}: DrawerProps) {
    return (
        <AnimatePresence>
            {open && (
                <motion.div
                    className="xl:hidden fixed inset-0 z-40 flex"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                >
                    <motion.div
                        className="absolute inset-0 bg-black/50"
                        onClick={onClose}
                        aria-hidden="true"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                    />
                    <motion.aside
                        className="relative w-64 max-w-[80vw] h-full bg-gh-l-canvas dark:bg-gh-canvas flex flex-col"
                        initial={{ x: "-100%" }}
                        animate={{ x: 0 }}
                        exit={{ x: "-100%" }}
                        transition={{ type: "spring", stiffness: 320, damping: 32, mass: 0.9 }}
                        style={{ touchAction: "pan-y" }}
                    >
                        <div className="flex items-center justify-between px-3 py-2.5">
                            <span className="text-sm text-gh-l-text dark:text-gh-text">
                                Medrae MedTube
                            </span>
                            <button
                                onClick={onClose}
                                aria-label="Close"
                                className="p-1.5 rounded-full hover:bg-gh-l-hover dark:hover:bg-gh-hover"
                            >
                                <X className="h-4 w-4 text-gh-l-text dark:text-gh-text" />
                            </button>
                        </div>
                        <SidebarBody
                            activeTab={activeTab}
                            onSelectCategory={(id) => {
                                onSelectCategory(id);
                                onClose();
                            }}
                            onResetClick={() => {
                                onResetClick();
                                onClose();
                            }}
                            onSyncClick={() => {
                                onSyncClick();
                                onClose();
                            }}
                            syncing={syncing}
                            expanded={true}
                        />
                    </motion.aside>
                </motion.div>
            )}
        </AnimatePresence>
    );
}

interface ResetDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onConfirm: () => void;
}

function ResetHistoryDialog({ open, onOpenChange, onConfirm }: ResetDialogProps) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="rounded-xl border-0 shadow-none">
                <DialogHeader>
                    <DialogTitle>Reset Watch History?</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                    <p className="text-sm">
                        This will reset your watch history and all videos will reappear in your
                        feed. Your likes and comments will not be affected.
                    </p>
                    <div className="flex gap-2 justify-end">
                        <Button
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                            className="border-0 shadow-none bg-gh-l-hover/70 dark:bg-gh-hover/40"
                        >
                            Cancel
                        </Button>
                        <Button onClick={onConfirm} className="shadow-none border-0">
                            Reset History
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

export interface MedTubeShellProps {
    watchingVideo: Video | null;
    children: React.ReactNode;
    drawerOpen: boolean;
    onOpenDrawer: () => void;
    onCloseDrawer: () => void;
    onBack: () => void;
    totalCount: number;
    syncing: boolean;
    onSync: () => void;
    showUploadForm: boolean;
    onToggleUpload: () => void;
    activeTab: string;
    onSelectCategory: (id: string) => void;
    onResetClick: () => void;
    resetDialogOpen: boolean;
    onResetDialogChange: (open: boolean) => void;
    onResetConfirm: () => void;
}

export function MedTubeShell({
    watchingVideo,
    children,
    drawerOpen,
    onOpenDrawer,
    onCloseDrawer,
    onBack,
    totalCount,
    syncing,
    onSync,
    showUploadForm,
    onToggleUpload,
    activeTab,
    onSelectCategory,
    onResetClick,
    resetDialogOpen,
    onResetDialogChange,
    onResetConfirm,
}: MedTubeShellProps) {
    const [sidebarHovered, setSidebarHovered] = useState(false);

    // Swipe right from the left edge → open drawer
    // Swipe left while open      → close drawer
    useEdgeSwipe({
        enabled: !watchingVideo,
        isOpen: drawerOpen,
        onOpen: onOpenDrawer,
        onClose: onCloseDrawer,
    });

    const sidebarProps: SidebarProps = {
        activeTab,
        onSelectCategory,
        onResetClick,
        onSyncClick: onSync,
        syncing,
    };

    return (
        <div className="fixed inset-0 flex flex-col bg-gh-l-canvas dark:bg-gh-canvas">
            <TopBar
                watchingVideo={watchingVideo}
                onBack={onBack}
                onOpenDrawer={onOpenDrawer}
                totalCount={totalCount}
                syncing={syncing}
                onSync={onSync}
                showUploadForm={showUploadForm}
                onToggleUpload={onToggleUpload}
            />

            <div className="flex-1 min-h-0 flex relative">
                {/* ─── Desktop floating hover sidebar ─── */}
                {!watchingVideo && (
                    <>
                        {/* Reserved rail space (keeps grid from being hidden by icons) */}
                        <div
                            className="hidden xl:block shrink-0"
                            style={{ width: RAIL_W }}
                            aria-hidden
                        />

                        {/* Actual sidebar — fixed, floats on hover */}
                        <aside
                            onMouseEnter={() => setSidebarHovered(true)}
                            onMouseLeave={() => setSidebarHovered(false)}
                            className="hidden xl:flex flex-col fixed top-[57px] bottom-0 left-0 z-20 bg-gh-l-canvas dark:bg-gh-canvas transition-[width] duration-150 ease-out overflow-hidden"
                            style={{ width: sidebarHovered ? EXPANDED_W : RAIL_W }}
                        >
                            <SidebarBody {...sidebarProps} expanded={sidebarHovered} />
                        </aside>
                    </>
                )}

                {/* ─── Mobile drawer ─── */}
                <MobileDrawer open={drawerOpen} onClose={onCloseDrawer} {...sidebarProps} />

                {/* ─── Page content ─── */}
                <div className="flex-1 min-w-0 flex flex-col min-h-0">
                    {children}
                </div>
            </div>

            <ResetHistoryDialog
                open={resetDialogOpen}
                onOpenChange={onResetDialogChange}
                onConfirm={onResetConfirm}
            />
        </div>
    );
}