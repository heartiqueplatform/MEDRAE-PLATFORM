// src/components/assessment-notes/FullscreenViewer.tsx
//
// Same lesson as the Resources FullscreenViewer:
// defaultLayoutPlugin() is a HOOK-USING function. Do NOT wrap it in
// useMemo. Call it unconditionally at the top of the component, every
// render. The early return must come AFTER it.

import React from "react";
import { Worker, Viewer } from "@react-pdf-viewer/core";
import { defaultLayoutPlugin } from "@react-pdf-viewer/default-layout";
import "@react-pdf-viewer/core/lib/styles/index.css";
import "@react-pdf-viewer/default-layout/lib/styles/index.css";
import { GlobalLoader } from "@/components/GlobalLoader";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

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
    const plugin = defaultLayoutPlugin();

    return (
        <AnimatePresence>
            {note && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-50 flex flex-col bg-background"
                >
                    <div className="flex justify-end p-2">
                        <Button onClick={onClose} variant="ghost" size="icon">
                            <X className="h-5 w-5" />
                        </Button>
                    </div>
                    {note.file_type === "pdf" ? (
                        <Worker workerUrl="https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js">
                            <Viewer
                                fileUrl={note.file_url}
                                plugins={[plugin]}
                                theme={isDarkMode ? "dark" : "light"}
                                renderLoader={() => (
                                    <div className="flex items-center justify-center w-full h-full">
                                        <GlobalLoader message="Loading PDF..." />
                                    </div>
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
                </motion.div>
            )}
        </AnimatePresence>
    );
}