// src/features/medtube/MedTubeSkeleton.tsx
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { VIDEO_GRID_CLASS } from "./constants";

export function VideoCardSkeleton() {
    return (
        <div className="animate-pulse">
            <Card className="border-0 rounded-xl shadow-none bg-gh-l-card dark:bg-gh-card">
                <div className="relative w-full aspect-video bg-gh-l-hover dark:bg-gh-hover rounded-t-xl" />
                <CardHeader className="pb-1.5 px-3 pt-2.5">
                    <div className="h-4 w-3/4 bg-gh-l-hover dark:bg-gh-hover rounded mb-2" />
                    <div className="flex items-center gap-2">
                        <div className="h-5 w-5 rounded-full bg-gh-l-hover dark:bg-gh-hover" />
                        <div className="h-3 w-20 bg-gh-l-hover dark:bg-gh-hover rounded" />
                    </div>
                </CardHeader>
                <CardContent className="px-3 pt-0 pb-3">
                    <div className="h-3 w-20 bg-gh-l-hover dark:bg-gh-hover rounded mb-2" />
                    <div className="space-y-1 mb-3">
                        <div className="h-3 w-full bg-gh-l-hover dark:bg-gh-hover rounded" />
                        <div className="h-3 w-3/4 bg-gh-l-hover dark:bg-gh-hover rounded" />
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}

export function VideoGridSkeleton() {
    return (
        <div className={VIDEO_GRID_CLASS}>
            {Array.from({ length: 12 }).map((_, i) => (
                <VideoCardSkeleton key={i} />
            ))}
        </div>
    );
}

export function MedTubeSkeleton() {
    return (
        <div className="fixed inset-0 flex flex-col bg-gh-l-canvas dark:bg-gh-canvas animate-pulse">
            <div className="shrink-0 flex items-center justify-between gap-2 px-3 md:px-5 py-2.5 md:py-3">
                <div className="h-8 w-8 rounded-full bg-gh-l-hover dark:bg-gh-hover" />
                <div className="flex-1 flex flex-col items-center gap-1.5">
                    <div className="h-3.5 w-20 rounded bg-gh-l-hover dark:bg-gh-hover" />
                    <div className="h-2 w-16 rounded bg-gh-l-hover dark:bg-gh-hover" />
                </div>
                <div className="flex items-center gap-1">
                    <div className="h-8 w-8 rounded-full bg-gh-l-hover dark:bg-gh-hover" />
                    <div className="h-8 w-8 rounded-full bg-gh-l-hover dark:bg-gh-hover" />
                </div>
            </div>
            <div className="flex-1 min-h-0 flex">
                <div className="hidden xl:block w-56 shrink-0 p-3 space-y-2">
                    {[1, 2, 3, 4, 5, 6, 7].map((i) => (
                        <div key={i} className="h-10 rounded-lg bg-gh-l-hover dark:bg-gh-hover" />
                    ))}
                </div>
                <div className="flex-1 min-w-0 overflow-hidden">
                    <div className="w-full px-3 md:px-5 lg:px-6 py-3 md:py-5 space-y-4">
                        <div className="h-10 rounded-xl bg-gh-l-hover dark:bg-gh-hover" />
                        <div className={VIDEO_GRID_CLASS}>
                            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => (
                                <VideoCardSkeleton key={i} />
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}