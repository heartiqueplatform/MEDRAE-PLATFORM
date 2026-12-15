// src/components/musicplayer/DownloadsContent.tsx

import React, { useMemo, useRef } from "react";
import { Download } from "lucide-react";
import { EpisodeRow } from "./EpisodeRow";

const noop = () => { };

export const DownloadsContent = React.memo(function DownloadsContent(props: any) {
    const {
        items, tracks, currentTrackSrc, isPlaying, progress,
        onSelectTrack, onRemove, getInteraction, onToggleReaction, onBrowse,
    } = props;

    /* ── O(1) lookup: build the episodeId → item map once per `items` change
       instead of scanning `items` inside `tracks.map`. */
    const itemByEpisodeId = useMemo(() => {
        const map = new Map<string, any>();
        for (const it of items) {
            if (it?.episodeId) map.set(it.episodeId, it);
        }
        return map;
    }, [items]);

    /* ── Per-row callback cache (same pattern as PlayerContent / EpisodesContent).
       DownloadsContent re-renders on every progress tick while audio is playing,
       so without stable callbacks every EpisodeRow re-renders 4-10×/sec. */
    const rowCallbacksCache = useRef<Map<string, {
        onSelect: () => void;
        onHide: () => void;
        onToggleReaction?: (kind: "like" | "love" | "save") => void;
        onRemoveDownload?: () => void;
    }>>(new Map());

    const prevCallbacksRef = useRef([
        onSelectTrack,
        onToggleReaction,
        onRemove,
    ]);
    if (
        prevCallbacksRef.current[0] !== onSelectTrack ||
        prevCallbacksRef.current[1] !== onToggleReaction ||
        prevCallbacksRef.current[2] !== onRemove
    ) {
        rowCallbacksCache.current.clear();
        prevCallbacksRef.current = [onSelectTrack, onToggleReaction, onRemove];
    }

    const getRowCallbacks = (t: any, index: number) => {
        const key = t.id || t.src || `idx_${index}`;
        let entry = rowCallbacksCache.current.get(key);
        if (!entry) {
            entry = {
                onSelect: () => onSelectTrack?.(t),
                onHide: noop,
                onToggleReaction:
                    t.id && onToggleReaction
                        ? (kind: "like" | "love" | "save") =>
                            onToggleReaction("episode", t.id, kind)
                        : undefined,
                onRemoveDownload:
                    t.id && onRemove ? () => onRemove(t.id) : undefined,
            };
            rowCallbacksCache.current.set(key, entry);
        }
        return entry;
    };

    return (
        <div className="w-full rounded-xl bg-gh-l-card dark:bg-gh-card p-4">
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold text-gh-l-text dark:text-gh-text">
                    Offline Downloads
                </h2>
                <span className="text-[10px] font-bold text-gh-l-muted dark:text-gh-muted">
                    {items.length} episode{items.length === 1 ? "" : "s"}
                </span>
            </div>

            {items.length === 0 && (
                <div className="py-10 text-center">
                    <Download size={36} className="mx-auto text-gh-l-muted dark:text-gh-muted mb-3 opacity-50" />
                    <p className="text-sm text-gh-l-text dark:text-gh-text font-bold mb-1">
                        No downloads yet
                    </p>
                    <p className="text-xs text-gh-l-muted dark:text-gh-muted mb-4">
                        Save episodes to listen without internet.
                    </p>
                    <button
                        onClick={onBrowse}
                        className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold"
                    >
                        Browse episodes
                    </button>
                </div>
            )}

            <div className="space-y-2">
                {tracks.map((t: any, i: number) => {
                    const isThisActive = currentTrackSrc === t.src;
                    const item = itemByEpisodeId.get(t.id);
                    const cbs = getRowCallbacks(t, i);
                    return (
                        <EpisodeRow
                            key={t.id || i}
                            track={t}
                            index={0}
                            isActive={isThisActive}
                            isPlaying={isPlaying && isThisActive}
                            progress={isThisActive ? progress : 0}
                            downloaded={true}
                            onSelect={cbs.onSelect}
                            isAdmin={false}
                            onHide={cbs.onHide}
                            interaction={t.id ? getInteraction?.("episode", t.id) : undefined}
                            onToggleReaction={cbs.onToggleReaction}
                            downloadState="downloaded"
                            downloadProgress={1}
                            onDownload={undefined}
                            onRemoveDownload={cbs.onRemoveDownload}
                            downloadSize={item?.size}
                        />
                    );
                })}
            </div>
        </div>
    );
});