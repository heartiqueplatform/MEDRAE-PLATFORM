// src/features/medtube/videoSource.ts
import type { VideoSource, VideoCacheEntry, Video } from "./types";

// ─── URL parsing ────────────────────────────────────────────────
const extractYouTubeId = (url: string): string | null => {
    if (!url) return null;
    const patterns = [
        /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/v\/|youtube\.com\/shorts\/)([^&\n?#]+)/,
        /youtube\.com\/watch\?.+v=([^&]+)/,
    ];
    for (const pattern of patterns) {
        const match = url.match(pattern);
        if (match && match[1]) return match[1];
    }
    return null;
};

const extractVimeoId = (url: string): string | null => {
    if (!url) return null;
    const match = url.match(/vimeo\.com\/(\d+)/);
    return match ? match[1] : null;
};

const isDirectVideoUrl = (url: string): boolean => {
    if (!url) return false;
    return /\.(mp4|webm|ogg|mov|avi|mkv)(\?.*)?$/i.test(url);
};

export const parseVideoSource = (input: string): VideoSource => {
    if (!input || input.trim() === "") {
        return { embed_type: "other", embed_id: null, embed_url: null };
    }
    const trimmed = input.trim();
    const youtubeId = extractYouTubeId(trimmed);
    if (youtubeId) {
        return {
            embed_type: "youtube",
            embed_id: youtubeId,
            embed_url: `https://www.youtube.com/embed/${youtubeId}`,
        };
    }
    const vimeoId = extractVimeoId(trimmed);
    if (vimeoId) {
        return {
            embed_type: "vimeo",
            embed_id: vimeoId,
            embed_url: `https://player.vimeo.com/video/${vimeoId}`,
        };
    }
    if (isDirectVideoUrl(trimmed)) {
        return { embed_type: "direct", embed_id: null, embed_url: trimmed };
    }
    return { embed_type: "other", embed_id: null, embed_url: trimmed };
};

// ─── Cache ──────────────────────────────────────────────────────
class VideoCacheManager {
    private static instance: VideoCacheManager;
    private cache: Map<string, VideoCacheEntry> = new Map();
    private readonly CACHE_DURATION = 5 * 60 * 1000;

    static getInstance(): VideoCacheManager {
        if (!VideoCacheManager.instance) {
            VideoCacheManager.instance = new VideoCacheManager();
        }
        return VideoCacheManager.instance;
    }

    private getCacheKey(userId: string, activeTab: string, watchedIds: string[]): string {
        return `${userId}-${activeTab}-${[...watchedIds].sort().join(",")}`;
    }

    get(userId: string, activeTab: string, watchedIds: string[]): VideoCacheEntry | null {
        const key = this.getCacheKey(userId, activeTab, watchedIds);
        const cached = this.cache.get(key);
        if (!cached) return null;
        if (Date.now() - cached.timestamp > this.CACHE_DURATION) {
            this.cache.delete(key);
            return null;
        }
        return cached;
    }

    set(
        userId: string,
        activeTab: string,
        watchedIds: string[],
        data: Video[],
        totalCount: number
    ): void {
        this.cache.set(this.getCacheKey(userId, activeTab, watchedIds), {
            data,
            totalCount,
            timestamp: Date.now(),
            userId,
            activeTab,
            watchedIds,
        });
    }

    clearForUser(userId: string): void {
        const keysToDelete: string[] = [];
        this.cache.forEach((value, key) => {
            if (value.userId === userId) keysToDelete.push(key);
        });
        keysToDelete.forEach((key) => this.cache.delete(key));
    }
}

export const videoCache = VideoCacheManager.getInstance();