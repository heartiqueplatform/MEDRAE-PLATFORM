// src/components/flashcard/FlashcardSkeleton.tsx
import { ImageIcon } from "lucide-react";

export function FlashcardSkeleton() {
    return (
        <div className="w-full min-h-[400px] rounded-none overflow-hidden bg-card animate-pulse">
            <div className="h-1.5 w-full bg-muted" />
            <div className="pt-5 pb-3">
                <div className="flex items-center gap-3 mb-3 px-4">
                    <div className="w-10 h-10 rounded-xl bg-muted" />
                    <div className="space-y-2">
                        <div className="h-2 w-24 rounded-full bg-muted" />
                        <div className="h-4 w-40 rounded-full bg-muted" />
                    </div>
                </div>
                <div className="flex gap-2 px-4">
                    <div className="h-4 w-14 rounded-md bg-muted" />
                    <div className="h-4 w-20 rounded-md bg-muted" />
                </div>
            </div>
            <div className="mx-3 mb-3 rounded-xl bg-muted/50 p-4">
                <div className="space-y-3">
                    <div className="h-3.5 w-full rounded bg-muted-foreground/20" />
                    <div className="h-3.5 w-full rounded bg-muted-foreground/20" />
                    <div className="h-3.5 w-[85%] rounded bg-muted-foreground/20" />
                    <div className="h-3.5 w-[60%] rounded bg-muted-foreground/20" />
                    <div className="h-32 w-full rounded-lg bg-muted-foreground/10 flex items-center justify-center">
                        <ImageIcon className="w-8 h-8 text-muted-foreground/40" />
                    </div>
                </div>
            </div>
            <div className="grid grid-cols-2 gap-3 mx-3 mb-3">
                <div className="h-12 rounded-lg bg-muted" />
                <div className="h-12 rounded-lg bg-muted" />
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-4">
                <div className="flex gap-2">
                    <div className="w-11 h-11 rounded-full bg-muted" />
                    <div className="w-11 h-11 rounded-full bg-muted" />
                    <div className="w-11 h-11 rounded-full bg-muted" />
                </div>
                <div className="flex gap-2">
                    <div className="h-6 w-14 rounded-full bg-muted" />
                    <div className="h-6 w-14 rounded-full bg-muted" />
                    <div className="h-6 w-14 rounded-full bg-muted" />
                </div>
            </div>
        </div>
    );
}