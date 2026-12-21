// src/components/dailystatus/DailyStatusCropModal.tsx
"use client";

import { AnimatePresence, motion } from "framer-motion";
import { createPortal } from "react-dom";
import Cropper from "react-easy-crop";
import { Button } from "@/components/ui/button";

export function DailyStatusCropModal({
    showCropModal,
    imageToCrop,
    crop, setCrop,
    zoom, setZoom,
    setCroppedAreaPixels,
    onCancel,
    onDone,
}: {
    showCropModal: boolean;
    imageToCrop: string | null;
    crop: { x: number; y: number };
    setCrop: (v: { x: number; y: number }) => void;
    zoom: number;
    setZoom: (v: number) => void;
    setCroppedAreaPixels: (v: any) => void;
    onCancel: () => void;
    onDone: () => void;
}) {
    if (typeof document === "undefined") return null;

    return createPortal(
        <AnimatePresence>
            {showCropModal && imageToCrop && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-[110] bg-black/80 flex items-center justify-center p-0"
                >
                    <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-muted/30 p-4 shadow-2xl">
                        <div className="relative h-80 w-full rounded-2xl overflow-hidden bg-black">
                            <Cropper
                                image={imageToCrop}
                                crop={crop}
                                zoom={zoom}
                                aspect={1}
                                onCropChange={setCrop}
                                onZoomChange={setZoom}
                                onCropComplete={(_, croppedPixels) =>
                                    setCroppedAreaPixels(croppedPixels)
                                }
                            />
                        </div>
                        <div className="mt-4 space-y-4">
                            <input
                                type="range"
                                min={1}
                                max={3}
                                step={0.1}
                                value={zoom}
                                onChange={(e) => setZoom(Number(e.target.value))}
                                className="w-full"
                            />
                            <div className="flex justify-end gap-3">
                                <Button variant="ghost" onClick={onCancel}>Cancel</Button>
                                <Button onClick={onDone} className="bg-blue-600 hover:bg-blue-700">
                                    Done Cropping
                                </Button>
                            </div>
                        </div>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>,
        document.body
    );
}