// src/components/chatroom/list/UnitListSection.tsx
// Handles: Top-active (50 + Show all) / A–Z letters / archived.
// Uses the precomputed maps from the parent — no local compute.
import { useCallback, useMemo, useState } from "react";
import {
    Archive, ChevronDown, ChevronRight, Clock,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { haptic } from "@/lib/haptics";
import type { Unit, Message } from "../types";
import type { UnitGroup } from "../chatHooks";
import UnitRow from "./UnitRow";
import { letterOf } from "./helpers";

const ACTIVE_UNITS_INITIAL = 50;

export type UnitView = "active" | "letters";

export interface UnitListSectionProps {
    visibleUnits: Unit[];
    archivedList: Unit[];
    pinnedUnits: Map<string, number>;
    activeUnit: string | null;
    layout: "stacked" | "columns";
    debouncedQuery: string;
    isSearching: boolean;
    // Precomputed
    groupedUnits?: UnitGroup[];
    lastMessageByUnit?: Record<string, Message | undefined>;
    unreadByUnit?: Record<string, number>;
    // Fallbacks (used only if precomputed missing)
    messagesMap?: Record<string, Message[]>;
    lastReadMap?: Record<string, number>;
    // Actions
    onOpen: (unit: Unit) => void;
    onLongPress: (unit: Unit) => void;
    onContextMenu: (unit: Unit) => void;
    onPressStart: (unit: Unit) => void;
    onPressEnd: () => void;
    // View toggle state (persisted by parent)
    unitView: UnitView;
    setUnitView: (v: UnitView) => void;
}

export default function UnitListSection({
    visibleUnits, archivedList, pinnedUnits,
    activeUnit, layout, debouncedQuery, isSearching,
    groupedUnits, lastMessageByUnit, unreadByUnit,
    messagesMap, lastReadMap,
    onOpen, onLongPress, onContextMenu, onPressStart, onPressEnd,
    unitView, setUnitView,
}: UnitListSectionProps) {
    const [showArchived, setShowArchived] = useState(false);
    const [showAllActive, setShowAllActive] = useState(false);
    const [openLetters, setOpenLetters] = useState<Set<string>>(new Set());

    // Fallback maps
    const lastMessageMap = useMemo(() => {
        if (lastMessageByUnit) return lastMessageByUnit;
        const out: Record<string, Message | undefined> = {};
        for (const u of visibleUnits) {
            const msgs = messagesMap?.[u.unit_code];
            out[u.unit_code] = msgs && msgs.length > 0 ? msgs[msgs.length - 1] : undefined;
        }
        return out;
    }, [lastMessageByUnit, visibleUnits, messagesMap]);

    const unreadMap = useMemo(() => {
        if (unreadByUnit) return unreadByUnit;
        const out: Record<string, number> = {};
        for (const u of visibleUnits) {
            const msgs = messagesMap?.[u.unit_code];
            if (!msgs || msgs.length === 0) { out[u.unit_code] = 0; continue; }
            const lastRead = lastReadMap?.[u.unit_code];
            if (!lastRead) { out[u.unit_code] = msgs.length; continue; }
            let idx = -1;
            for (let i = msgs.length - 1; i >= 0; i--) {
                if (msgs[i].id === lastRead) { idx = i; break; }
            }
            out[u.unit_code] = idx >= 0 ? msgs.length - (idx + 1) : msgs.length;
        }
        return out;
    }, [unreadByUnit, visibleUnits, messagesMap, lastReadMap]);

    // Active view — top 50 by recency, pinned first
    const activeUnitsSorted = useMemo(() => {
        const q = debouncedQuery.trim().toLowerCase();
        const source = q
            ? visibleUnits.filter((u) =>
                (u.title || "").toLowerCase().includes(q) ||
                (u.unit_code || "").toLowerCase().includes(q))
            : visibleUnits;

        const withKey = source.map((u) => {
            const last = lastMessageMap[u.unit_code];
            const ts = last ? new Date(last.created_at).getTime() : 0;
            const isPinned = pinnedUnits.has(u.unit_code);
            const pinTs = pinnedUnits.get(u.unit_code) ?? 0;
            return { unit: u, ts, isPinned, pinTs };
        });

        withKey.sort((a, b) => {
            if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
            if (a.isPinned && b.isPinned) return b.pinTs - a.pinTs;
            if (a.ts !== b.ts) return b.ts - a.ts;
            return (a.unit.title || "").localeCompare(b.unit.title || "");
        });
        return withKey.map((x) => x.unit);
    }, [visibleUnits, lastMessageMap, pinnedUnits, debouncedQuery]);

    const displayedActive = useMemo(() => {
        if (isSearching || showAllActive) return activeUnitsSorted;
        return activeUnitsSorted.slice(0, ACTIVE_UNITS_INITIAL);
    }, [activeUnitsSorted, isSearching, showAllActive]);

    const hiddenActiveCount =
        !isSearching && !showAllActive
            ? Math.max(0, activeUnitsSorted.length - ACTIVE_UNITS_INITIAL)
            : 0;

    // Letters view
    const grouped: UnitGroup[] = useMemo(() => {
        if (!isSearching && groupedUnits) return groupedUnits;
        const q = debouncedQuery.trim().toLowerCase();
        const source = q
            ? visibleUnits.filter((u) =>
                (u.title || "").toLowerCase().includes(q) ||
                (u.unit_code || "").toLowerCase().includes(q))
            : visibleUnits;
        const buckets = new Map<string, Unit[]>();
        for (const u of source) {
            const letter = letterOf(u.title);
            if (!buckets.has(letter)) buckets.set(letter, []);
            buckets.get(letter)!.push(u);
        }
        const letters = Array.from(buckets.keys()).sort((a, b) => {
            if (a === "#") return 1;
            if (b === "#") return -1;
            return a.localeCompare(b);
        });
        return letters.map((letter) => ({ letter, units: buckets.get(letter)! }));
    }, [groupedUnits, isSearching, debouncedQuery, visibleUnits]);

    const toggleLetter = useCallback((letter: string) => {
        try { haptic(10); } catch { }
        setOpenLetters((prev) => {
            const next = new Set(prev);
            if (next.has(letter)) next.delete(letter);
            else next.add(letter);
            return next;
        });
    }, []);

    const rowProps = (unit: Unit) => ({
        unit,
        lastMessage: lastMessageMap[unit.unit_code],
        unread: unreadMap[unit.unit_code] || 0,
        isPinned: pinnedUnits.has(unit.unit_code),
        isActive: activeUnit === unit.unit_code && layout === "columns",
        onOpen,
        onLongPress,
        onContextMenu,
        onPressStart,
        onPressEnd,
    });

    // ── View toggle ──────────────────────────────────────────
    const renderViewToggle = () => {
        if (isSearching) return null;
        return (
            <div className="flex items-center justify-end px-2.5 pb-1.5">
                <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-gray-100 dark:bg-[#21262d]">
                    <button
                        onClick={() => setUnitView("active")}
                        className={cn(
                            "h-6 px-2 rounded-md text-[10.5px] font-semibold transition-all flex items-center gap-1",
                            unitView === "active"
                                ? "bg-white dark:bg-[#161b22] text-gray-900 dark:text-white shadow-sm"
                                : "text-gray-500 dark:text-gray-400"
                        )}
                    >
                        <Clock size={10} /> Top active
                    </button>
                    <button
                        onClick={() => setUnitView("letters")}
                        className={cn(
                            "h-6 px-2 rounded-md text-[10.5px] font-semibold transition-all flex items-center gap-1",
                            unitView === "letters"
                                ? "bg-white dark:bg-[#161b22] text-gray-900 dark:text-white shadow-sm"
                                : "text-gray-500 dark:text-gray-400"
                        )}
                    >
                        A–Z
                    </button>
                </div>
            </div>
        );
    };

    // ── Active view ──────────────────────────────────────────
    const renderActive = () => (
        <>
            {displayedActive.length === 0 && (
                <div className="px-2.5 py-3 text-[11px] text-gray-400 dark:text-gray-500">
                    {isSearching ? `No units match "${debouncedQuery}".` : "No units available."}
                </div>
            )}
            {displayedActive.map((unit) => (
                <UnitRow key={unit.unit_code} {...rowProps(unit)} variant="active" />
            ))}
            {hiddenActiveCount > 0 && (
                <button
                    onClick={() => { try { haptic(10); } catch { } setShowAllActive(true); }}
                    className="w-full mt-2 flex items-center justify-center gap-2 px-3 py-3 rounded-lg bg-gray-50 dark:bg-[#21262d]/60 hover:bg-gray-100 dark:hover:bg-[#21262d] active:scale-[0.98] transition-all"
                >
                    <Clock size={14} className="text-gray-500 dark:text-gray-400" />
                    <span className="text-[12px] font-semibold text-gray-700 dark:text-gray-300">
                        Show all {activeUnitsSorted.length} units
                    </span>
                    <ChevronDown size={13} className="text-gray-400" />
                </button>
            )}
            {showAllActive && hiddenActiveCount === 0 && activeUnitsSorted.length > ACTIVE_UNITS_INITIAL && (
                <button
                    onClick={() => { try { haptic(10); } catch { } setShowAllActive(false); }}
                    className="w-full mt-2 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-[11.5px] font-semibold text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-[#21262d] transition-all"
                >
                    Show fewer
                    <ChevronRight size={13} className="rotate-[-90deg]" />
                </button>
            )}
        </>
    );

    // ── Letters view ─────────────────────────────────────────
    const renderLetters = () => (
        <>
            {grouped.length === 0 && (
                <div className="px-2.5 py-3 text-[11px] text-gray-400 dark:text-gray-500">
                    {isSearching ? `No units match "${debouncedQuery}".` : "No units available."}
                </div>
            )}
            {grouped.map(({ letter, units }) => {
                const isOpen = isSearching || openLetters.has(letter);
                const count = units.length;
                return (
                    <div key={letter} className="mb-0.5">
                        <button
                            onClick={() => toggleLetter(letter)}
                            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-[#21262d] transition-colors"
                        >
                            {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                            <span className="text-[12px] font-bold text-gray-700 dark:text-gray-300 w-5 text-left">
                                {letter}
                            </span>
                            <span className="text-[10.5px] font-medium text-gray-400 dark:text-gray-500">
                                ({count})
                            </span>
                        </button>
                        {isOpen && units.map((unit) => (
                            <UnitRow key={unit.unit_code} {...rowProps(unit)} variant="active" />
                        ))}
                    </div>
                );
            })}
        </>
    );

    // ── Archived ─────────────────────────────────────────────
    const renderArchived = () => (
        archivedList.length > 0 && (
            <div className="mt-2">
                <button
                    onClick={() => setShowArchived((v) => !v)}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-[#21262d] transition-colors"
                >
                    {showArchived ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    <Archive size={14} />
                    <span className="text-[12px] font-semibold">Archived ({archivedList.length})</span>
                </button>
                {showArchived && archivedList.map((unit) => (
                    <UnitRow
                        key={unit.unit_code}
                        unit={unit}
                        lastMessage={lastMessageMap[unit.unit_code]}
                        unread={0}
                        isPinned={false}
                        isActive={false}
                        variant="archived"
                        onOpen={onOpen}
                        onLongPress={onLongPress}
                        onContextMenu={onContextMenu}
                        onPressStart={onPressStart}
                        onPressEnd={onPressEnd}
                    />
                ))}
            </div>
        )
    );

    return (
        <>
            {renderViewToggle()}
            {unitView === "active" ? renderActive() : renderLetters()}
            {renderArchived()}
        </>
    );
}