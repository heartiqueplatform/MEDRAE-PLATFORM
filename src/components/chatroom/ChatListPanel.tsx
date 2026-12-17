// src/components/chatroom/ChatListPanel.tsx
// ─────────────────────────────────────────────────────────────
// Shell: header, search, pill tabs, tab content.
// Row rendering, sections, and helpers are in ./list/*.
// ─────────────────────────────────────────────────────────────
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    Search, X, Maximize2, Minimize2, UserPlus, MessageSquare,
    Sparkles, Users,
    ChevronRight,
} from "lucide-react";
import { haptic } from "@/lib/haptics";
import type {
    Unit, Message, LayoutMode, DMThreadSummary,
} from "./types";
import type { UnitGroup } from "./chatHooks";
import type { BuddyRow } from "./useBuddies";
import PeopleSheet, { type PersonResult } from "./PeopleSheet";
import PillBar, { type ChatTab } from "./list/PillBar";
import UnitListSection, { type UnitView } from "./list/UnitListSection";
import BuddyListSection from "./list/BuddyListSection";
import BuddyRowView from "./list/BuddyRowView";
import { SubSectionHeader, EmptyUnits } from "./list/Sections";
import { UserProfileModal } from "@/components/UserProfileModal";

const TAB_STORAGE_KEY = "chat_last_tab";
const UNIT_VIEW_STORAGE_KEY = "chat_units_view";

interface Props {
    // Units
    visibleUnits: Unit[];
    archivedList: Unit[];
    messagesMap: Record<string, Message[]>;
    lastReadMap: Record<string, number>;
    pinnedUnits: Map<string, number>;
    activeUnit: string | null;
    onOpenUnit: (unit: Unit) => void;
    onOpenActionSheet: (unit: Unit) => void;
    // Precomputed unit maps
    groupedUnits?: UnitGroup[];
    lastMessageByUnit?: Record<string, Message | undefined>;
    unreadByUnit?: Record<string, number>;
    // Personal
    dmThreads: DMThreadSummary[];
    activeThreadId: string | null;
    onOpenThread: (threadId: string) => void;
    onOpenPeople: (user: PersonResult) => void;
    onSearchUsers: (q: string) => Promise<PersonResult[]>;
    suggestedUsers: PersonResult[];
    currentUserId: string;
    buddies: BuddyRow[];
    suggestions: BuddyRow[];
    myInstitution: string | null;
    onOpenBuddy: (buddy: BuddyRow) => void;
    onOpenSuggestion: (s: BuddyRow) => void;
    loadingBuddies: boolean;
    // Search
    searchQuery: string;
    setSearchQuery: (v: string) => void;
    // Layout
    onClose?: () => void;
    layout: LayoutMode;
    showHeaderClose: boolean;
    desktopMode?: "fullscreen" | "floating";
    onToggleDesktopMode?: () => void;
}

export default function ChatListPanel({
    visibleUnits, archivedList, messagesMap, lastReadMap, pinnedUnits,
    activeUnit, onOpenUnit, onOpenActionSheet,
    groupedUnits, lastMessageByUnit, unreadByUnit,
    dmThreads, activeThreadId, onOpenThread, onOpenPeople,
    onSearchUsers, suggestedUsers, currentUserId,
    buddies, suggestions, myInstitution,
    onOpenBuddy, onOpenSuggestion, loadingBuddies,
    searchQuery, setSearchQuery,
    onClose, layout, showHeaderClose, desktopMode, onToggleDesktopMode,
}: Props) {
    const [peopleOpen, setPeopleOpen] = useState(false);
    // Long-press on a buddy / suggestion row → opens the user's profile modal
    const [longPressUserId, setLongPressUserId] = useState<string | null>(null);

    // Tab persistence
    const [tab, setTab] = useState<ChatTab>(() => {
        if (typeof window === "undefined") return "buddies";
        const saved = localStorage.getItem(TAB_STORAGE_KEY);
        if (saved === "buddies" || saved === "units" || saved === "all") return saved;
        return "buddies";
    });
    useEffect(() => {
        if (typeof window === "undefined") return;
        localStorage.setItem(TAB_STORAGE_KEY, tab);
    }, [tab]);

    // Units view persistence
    const [unitView, setUnitView] = useState<UnitView>(() => {
        if (typeof window === "undefined") return "active";
        const saved = localStorage.getItem(UNIT_VIEW_STORAGE_KEY);
        if (saved === "active" || saved === "letters") return saved;
        return "active";
    });
    useEffect(() => {
        if (typeof window === "undefined") return;
        localStorage.setItem(UNIT_VIEW_STORAGE_KEY, unitView);
    }, [unitView]);

    // Debounced search
    const [debouncedQuery, setDebouncedQuery] = useState(searchQuery);
    useEffect(() => {
        const id = setTimeout(() => setDebouncedQuery(searchQuery), 150);
        return () => clearTimeout(id);
    }, [searchQuery]);

    // Long-press on unit rows (opens ChatActionSheet)
    const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const longPressFiredRef = useRef(false);
    useEffect(() => () => {
        if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    }, []);

    const startLongPress = useCallback((unit: Unit) => {
        longPressFiredRef.current = false;
        if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = setTimeout(() => {
            longPressFiredRef.current = true;
            try { haptic(20); } catch { /* ignore */ }
            onOpenActionSheet(unit);
        }, 500);
    }, [onOpenActionSheet]);

    const cancelLongPress = useCallback(() => {
        if (longPressTimerRef.current) {
            clearTimeout(longPressTimerRef.current);
            longPressTimerRef.current = null;
        }
    }, []);

    const handleRowClick = useCallback((unit: Unit) => {
        if (longPressFiredRef.current) { longPressFiredRef.current = false; return; }
        onOpenUnit(unit);
    }, [onOpenUnit]);

    const handleContextMenu = useCallback((unit: Unit) => {
        if (longPressFiredRef.current) { longPressFiredRef.current = false; return; }
        onOpenActionSheet(unit);
    }, [onOpenActionSheet]);

    // Long-press on a buddy/suggestion row → open the profile modal
    const handleLongPressBuddy = useCallback((b: BuddyRow) => {
        setLongPressUserId(b.user_id);
    }, []);
    // Sort buddies by dmThreads order (most recent activity first).
    // dmThreads is the real-time source of truth — re-sorted on every new message.
    const sortedBuddies = useMemo(() => {
        const orderIdx = new Map<string, number>();
        dmThreads.forEach((t, i) => orderIdx.set(t.thread.id, i));
        return [...buddies].sort((a, b) => {
            const ai = a.thread_id ? orderIdx.get(a.thread_id) : undefined;
            const bi = b.thread_id ? orderIdx.get(b.thread_id) : undefined;
            if (ai !== undefined && bi !== undefined) return ai - bi;
            if (ai !== undefined) return -1;
            if (bi !== undefined) return 1;
            const at = a.last_message_at ? new Date(a.last_message_at).getTime() : 0;
            const bt = b.last_message_at ? new Date(b.last_message_at).getTime() : 0;
            return bt - at;
        });
    }, [buddies, dmThreads]);
    const isSearching = debouncedQuery.trim().length > 0;
    const hasUnits = visibleUnits.length > 0 || archivedList.length > 0;
    const buddyCount = buddies.length + suggestions.length;
    const unitCount = visibleUnits.length;

    return (
        <div className="flex flex-col h-full w-full overflow-hidden bg-white dark:bg-[#161b22]">

            {/* HEADER */}
            <div className="shrink-0 px-4 pt-4 pb-3 flex items-center justify-between gap-2 bg-white dark:bg-[#161b22]">
                <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                    <h1 className="text-[17px] font-bold tracking-tight text-gray-900 dark:text-white leading-tight truncate">
                        Nurses' Messaging Rooms
                    </h1>
                    <div className="flex items-center gap-2 min-w-0">
                        <span className="relative flex h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                        <p className="text-[10.5px] font-medium text-gray-500 dark:text-gray-400 truncate">
                            {unitCount} units · {buddies.length} buddies
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                    {desktopMode && onToggleDesktopMode && (
                        <button
                            onClick={onToggleDesktopMode}
                            aria-label={desktopMode === "fullscreen" ? "Minimize chat" : "Maximize chat"}
                            className="hidden md:flex h-8 w-8 rounded-lg bg-gray-100 dark:bg-[#21262d] items-center justify-center text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-[#30363d] transition-all active:scale-90"
                        >
                            {desktopMode === "fullscreen"
                                ? <Minimize2 size={14} strokeWidth={2} />
                                : <Maximize2 size={14} strokeWidth={2} />}
                        </button>
                    )}
                    {showHeaderClose && onClose && (
                        <button
                            onClick={onClose}
                            aria-label="Close"
                            className="h-8 w-8 rounded-lg bg-gray-100 dark:bg-[#21262d] flex items-center justify-center text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-[#30363d] transition-all active:scale-90"
                        >
                            <X size={14} strokeWidth={2} />
                        </button>
                    )}
                </div>
            </div>

            {/* SEARCH */}
            <div className="shrink-0 px-3 pb-2 bg-white dark:bg-[#161b22]">
                <div className="relative">
                    <Search
                        className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-gray-500 pointer-events-none"
                        strokeWidth={2}
                    />
                    <input
                        type="text"
                        inputMode="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={
                            tab === "buddies"
                                ? "Search buddies…"
                                : tab === "units"
                                    ? "Search units…"
                                    : "Search units or buddies…"
                        }
                        className="w-full h-9 pl-9 pr-9 rounded-lg bg-gray-100 dark:bg-[#21262d] text-sm text-gray-800 dark:text-gray-200 placeholder:text-gray-400 dark:placeholder:text-gray-500 border-0 outline-none focus:ring-2 focus:ring-gray-300 dark:focus:ring-[#30363d] transition-all"
                    />
                    {searchQuery && (
                        <button
                            onClick={() => setSearchQuery("")}
                            aria-label="Clear search"
                            className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center rounded-full hover:bg-gray-200 dark:hover:bg-[#30363d] text-gray-500 dark:text-gray-400 transition-colors"
                        >
                            <X size={14} />
                        </button>
                    )}
                </div>
            </div>

            {/* PILLS */}
            <PillBar
                active={tab}
                onChange={setTab}
                buddyCount={buddyCount}
                unitCount={unitCount}
            />

            {/* CONTENT */}
            <div
                className="flex-1 overflow-y-auto overscroll-contain custom-scrollbar px-2"
                style={{ touchAction: "pan-y", WebkitOverflowScrolling: "touch" }}
            >
                <div className="flex flex-col">
                    {tab === "buddies" && (
                        <>
                            <BuddyListSection
                                buddies={buddies}
                                suggestions={suggestions}
                                myInstitution={myInstitution}
                                loadingBuddies={loadingBuddies}
                                dmThreads={dmThreads}
                                activeThreadId={activeThreadId}
                                layout={layout}
                                debouncedQuery={debouncedQuery}
                                isSearching={isSearching}
                                onOpenBuddy={onOpenBuddy}
                                onOpenSuggestion={onOpenSuggestion}
                                onLongPressBuddy={handleLongPressBuddy}
                                onContextMenuBuddy={handleLongPressBuddy}
                            />
                            <button
                                onClick={() => { try { haptic(15); } catch { } setPeopleOpen(true); }}
                                className="
        group relative mt-3 w-full flex items-center gap-3 px-3 py-3 rounded-2xl
        bg-gradient-to-r from-emerald-500/10 via-teal-500/8 to-emerald-500/10
        dark:from-emerald-500/15 dark:via-teal-500/10 dark:to-emerald-500/15
        hover:from-emerald-500/15 hover:via-teal-500/12 hover:to-emerald-500/15
        dark:hover:from-emerald-500/20 dark:hover:via-teal-500/15 dark:hover:to-emerald-500/20
        hover:shadow-lg hover:shadow-emerald-500/10 dark:hover:shadow-emerald-500/15
        hover:-translate-y-0.5
        active:scale-[0.98] active:translate-y-0
        transition-all duration-200
        overflow-hidden
        focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50
    "
                                style={{ touchAction: "manipulation" }}
                                aria-label="Find people to message"
                            >
                                {/* Subtle radial glow accent — top-right corner */}
                                <div className="pointer-events-none absolute -top-8 -right-8 h-24 w-24 rounded-full bg-emerald-400/20 dark:bg-emerald-400/15 blur-2xl" />

                                {/* Avatar slot — solid gradient circle, like a real user avatar */}
                                <div className="relative shrink-0">
                                    <div className="h-11 w-11 rounded-full bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center text-white shadow-md shadow-emerald-500/25">
                                        <UserPlus
                                            size={18}
                                            strokeWidth={2.4}
                                            className="transition-transform duration-200 group-hover:scale-110"
                                        />
                                    </div>
                                    {/* Pulse dot — signals "new" without a border */}
                                    <span className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#161b22] flex items-center justify-center">
                                        <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                                    </span>
                                </div>

                                {/* Text */}
                                <div className="relative flex flex-col text-left min-w-0 flex-1">
                                    <span className="text-[13px] font-bold text-gray-900 dark:text-gray-100 leading-tight">
                                        Find people
                                    </span>
                                    <span className="text-[11px] text-gray-600 dark:text-gray-400 leading-snug truncate">
                                        Search Medrae members or invite a friend
                                    </span>
                                </div>

                                {/* Right CTA pill — solid emerald with chevron */}
                                <div className="relative shrink-0 flex items-center gap-1 px-3 h-8 rounded-full bg-emerald-500 text-white text-[11px] font-bold shadow-sm shadow-emerald-500/30 group-hover:shadow-md group-hover:shadow-emerald-500/40 transition-shadow">
                                    Add
                                    <ChevronRight size={13} strokeWidth={2.5} />
                                </div>
                            </button>
                        </>
                    )}

                    {tab === "units" && (
                        <>
                            {hasUnits ? (
                                <UnitListSection
                                    visibleUnits={visibleUnits}
                                    archivedList={archivedList}
                                    pinnedUnits={pinnedUnits}
                                    activeUnit={activeUnit}
                                    layout={layout}
                                    debouncedQuery={debouncedQuery}
                                    isSearching={isSearching}
                                    groupedUnits={groupedUnits}
                                    lastMessageByUnit={lastMessageByUnit}
                                    unreadByUnit={unreadByUnit}
                                    messagesMap={messagesMap}
                                    lastReadMap={lastReadMap}
                                    onOpen={handleRowClick}
                                    onLongPress={startLongPress}
                                    onContextMenu={handleContextMenu}
                                    onPressStart={startLongPress}
                                    onPressEnd={cancelLongPress}
                                    unitView={unitView}
                                    setUnitView={setUnitView}
                                />
                            ) : (
                                <EmptyUnits isSearching={isSearching} query={debouncedQuery} />
                            )}
                        </>
                    )}

                    {tab === "all" && (
                        <>
                            {sortedBuddies.length > 0 && (
                                <>
                                    <SubSectionHeader
                                        icon={<MessageSquare size={11} />}
                                        label="Buddies"
                                        count={sortedBuddies.length}
                                    />
                                    {sortedBuddies.map((b) => (
                                        <BuddyRowView
                                            key={b.user_id}
                                            buddy={b}
                                            isActive={!!b.thread_id && b.thread_id === activeThreadId && layout === "columns"}
                                            isSuggestion={false}
                                            onTap={onOpenBuddy}
                                            onLongPress={handleLongPressBuddy}
                                            onContextMenu={handleLongPressBuddy}
                                        />
                                    ))}
                                </>
                            )}

                            {hasUnits && (
                                <>
                                    <SubSectionHeader
                                        icon={<Users size={11} />}
                                        label="Nursing units"
                                        count={unitCount}
                                    />
                                    <UnitListSection
                                        visibleUnits={visibleUnits}
                                        archivedList={archivedList}
                                        pinnedUnits={pinnedUnits}
                                        activeUnit={activeUnit}
                                        layout={layout}
                                        debouncedQuery={debouncedQuery}
                                        isSearching={isSearching}
                                        groupedUnits={groupedUnits}
                                        lastMessageByUnit={lastMessageByUnit}
                                        unreadByUnit={unreadByUnit}
                                        messagesMap={messagesMap}
                                        lastReadMap={lastReadMap}
                                        onOpen={handleRowClick}
                                        onLongPress={startLongPress}
                                        onContextMenu={handleContextMenu}
                                        onPressStart={startLongPress}
                                        onPressEnd={cancelLongPress}
                                        unitView={unitView}
                                        setUnitView={setUnitView}
                                    />
                                </>
                            )}

                            {!isSearching && suggestions.length > 0 && (
                                <>
                                    <SubSectionHeader
                                        icon={<Sparkles size={11} />}
                                        label="Suggested"
                                        count={suggestions.length}
                                    />
                                    {suggestions.map((s) => (
                                        <BuddyRowView
                                            key={s.user_id}
                                            buddy={s}
                                            isActive={false}
                                            isSuggestion={true}
                                            onTap={onOpenSuggestion}
                                            onLongPress={handleLongPressBuddy}
                                            onContextMenu={handleLongPressBuddy}
                                        />
                                    ))}
                                </>
                            )}
                        </>
                    )}
                </div>
            </div>

            <div className="shrink-0 py-2.5 text-center bg-gray-50 dark:bg-[#21262d]/50">
                <p className="text-[9px] font-medium text-gray-400 dark:text-gray-500">Medrae · Clinical roster</p>
            </div>

            <PeopleSheet
                open={peopleOpen}
                onClose={() => setPeopleOpen(false)}
                currentUserId={currentUserId}
                suggested={suggestedUsers}
                onSearch={onSearchUsers}
                onOpenUser={(u) => {
                    setPeopleOpen(false);
                    onOpenPeople(u);
                }}
            />

            {/* Long-press on a buddy/suggestion row → user profile modal */}
            <UserProfileModal
                userId={longPressUserId}
                onClose={() => setLongPressUserId(null)}
            />
        </div>
    );
}