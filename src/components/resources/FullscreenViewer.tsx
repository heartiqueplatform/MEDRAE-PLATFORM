// src/components/resources/FullscreenViewer.tsx
//
// Fullscreen viewer for a note. PDFs go through @react-pdf-viewer/core;
// everything else falls back to an iframe.
//
// CRITICAL: defaultLayoutPlugin() is a HOOK-USING function. It internally
// calls React hooks (usePlugin, useDefaultLayout, ...). It MUST be called
// unconditionally at the top level of the component on EVERY render.
//
// DO NOT wrap it in useMemo(() => defaultLayoutPlugin(), []).
//   Render 1: useMemo runs the factory → defaultLayoutPlugin's internal
//             hooks register.
//   Render 2: useMemo returns cache → factory skipped → internal hooks
//             never register → React sees fewer hooks → throws
//             "Rendered fewer hooks than expected."
//
// Call it directly. The `if (!note) return null` AFTER it is safe because
// the hook sequence is identical on every render.

import React from "react";
import { Worker, Viewer } from "@react-pdf-viewer/core";
import { defaultLayoutPlugin } from "@react-pdf-viewer/default-layout";
import "@react-pdf-viewer/core/lib/styles/index.css";
import "@react-pdf-viewer/default-layout/lib/styles/index.css";
import "@/styles/pdfOverrides.css";
import { Button } from "@/components/ui/button";
import { GlobalLoader } from "@/components/GlobalLoader";
import { X } from "lucide-react";

export type FullscreenViewerProps = {
    note: any | null;
    onClose: () => void;
    isDarkMode: boolean;
};

export function FullscreenViewer({
    note,
    onClose,
    isDarkMode,
}: FullscreenViewerProps) {
    // Hook-using call — unconditional, top of function, every render.
    const plugin = defaultLayoutPlugin();

    // Early return is AFTER the hook. Safe.
    if (!note) return null;

    return (
        <div className="fixed inset-0 bg-black z-50 flex flex-col">
            <div className="flex justify-end p-2">
                <Button onClick={onClose} variant="ghost" className="text-white">
                    <X className="h-6 w-6" />
                </Button>
            </div>
            {note.file_type === "pdf" ? (
                <Worker workerUrl="https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js">
                    <Viewer
                        fileUrl={note.file_url}
                        plugins={[plugin]}
                        theme={isDarkMode ? "dark" : "light"}
                        renderLoader={() => (
                            <GlobalLoader message="Medrae is Downloading PDF..." />
                        )}
                    />
                </Worker>
            ) : (
                <iframe
                    src={note.file_url}
                    className="flex-1 w-full"
                    style={{ border: "none" }}
                    title={note.title}
                />
            )}
        </div>
    );
}