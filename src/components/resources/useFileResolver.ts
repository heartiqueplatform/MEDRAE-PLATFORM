// src/components/resources/useFileResolver.ts
//
// Cache-first file resolver:
//  - 1st view: downloads once, saves to IndexedDB (offlineStorage), returns blob URL
//  - next view: reads from IndexedDB → zero network
//  - dedupes concurrent requests for the same file
//  - tracks offlineFiles (which notes are cached locally)
//  - downloadingIdRef is the in-flight guard; downloadingId state drives the spinner

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { saveFile, getFile } from "@/lib/offlineStorage";

export function useFileResolver(userId: string | null) {
    const [offlineFiles, setOfflineFiles] = useState<string[]>([]);
    const [downloadingId, setDownloadingId] = useState<string | null>(null);
    const downloadingIdRef = useRef<string | null>(null);
    const inflightDownloads = useRef<Map<string, Promise<Blob>>>(new Map());
    const isMounted = useRef(true);

    useEffect(() => {
        isMounted.current = true;
        return () => {
            isMounted.current = false;
        };
    }, []);

    useEffect(() => {
        if (navigator.storage?.persist) {
            navigator.storage.persist().catch(() => { });
        }
    }, []);

    const resolveFileUrl = useCallback(async (note: any): Promise<string> => {
        const cached = await getFile(note.id);
        if (cached) return URL.createObjectURL(cached);

        if (inflightDownloads.current.has(note.id)) {
            const blob = await inflightDownloads.current.get(note.id)!;
            return URL.createObjectURL(blob);
        }

        const task = (async () => {
            const res = await fetch(note.file_url);
            if (!res.ok) throw new Error(`Download failed: ${res.status}`);
            const blob = await res.blob();
            await saveFile(note.id, blob);
            return blob;
        })();

        inflightDownloads.current.set(note.id, task);
        try {
            const blob = await task;
            return URL.createObjectURL(blob);
        } finally {
            inflightDownloads.current.delete(note.id);
        }
    }, []);

    const handleViewNote = useCallback(
        async (
            note: any,
            isPremium: boolean,
            onPremiumRequired: (note: any) => void,
            onOpenFullscreen: (note: any) => void,
            onIncrementView: (noteId: string) => void,
        ) => {
            if (!isPremium) {
                onPremiumRequired(note);
                return;
            }

            if (downloadingIdRef.current === note.id) return;

            downloadingIdRef.current = note.id;
            setDownloadingId(note.id);
            try {
                const url = await resolveFileUrl(note);
                if (isMounted.current) onOpenFullscreen({ ...note, file_url: url });

                const seenKey = `seen_${note.id}`;
                if (!localStorage.getItem(seenKey)) {
                    localStorage.setItem(seenKey, "1");
                    supabase
                        .from("note_views")
                        .upsert(
                            { note_id: note.id, user_id: userId || null },
                            { onConflict: ["note_id", "user_id"] },
                        )
                        .then(({ error }) => {
                            if (!error && isMounted.current) onIncrementView(note.id);
                        });
                } else {
                    if (isMounted.current) onIncrementView(note.id);
                }
            } catch (err) {
                console.error("View error:", err);
                alert("Failed to load file. Check your connection.");
            } finally {
                downloadingIdRef.current = null;
                if (isMounted.current) setDownloadingId(null);
            }
        },
        [userId, resolveFileUrl],
    );

    const handleDownloadNote = useCallback(
        async (
            note: any,
            isPremium: boolean,
            onPremiumRequired: (note: any) => void,
        ) => {
            if (!isPremium) {
                onPremiumRequired(note);
                return;
            }
            if (downloadingIdRef.current === note.id) return;

            downloadingIdRef.current = note.id;
            setDownloadingId(note.id);
            try {
                await resolveFileUrl(note);
                if (isMounted.current) {
                    setOfflineFiles((prev) =>
                        prev.includes(note.id) ? prev : [...prev, note.id],
                    );
                }
                alert("Saved offline!");
            } catch (err) {
                console.error("Failed to save offline:", err);
                alert("Failed to save offline.");
            } finally {
                downloadingIdRef.current = null;
                if (isMounted.current) setDownloadingId(null);
            }
        },
        [resolveFileUrl],
    );

    return {
        offlineFiles,
        setOfflineFiles,
        downloadingId,
        resolveFileUrl,
        handleViewNote,
        handleDownloadNote,
    };
}