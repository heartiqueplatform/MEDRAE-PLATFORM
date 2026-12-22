// src/components/MicroCase/MicroCaseSkeleton.tsx
import { Card, CardContent } from "@/components/ui/card";

export function MicroCaseSkeleton() {
    return (
        <Card className="relative overflow-hidden border-0 bg-white dark:bg-[#0d1117] rounded-2xl animate-pulse mb-3">
            <div className="px-3 pt-3 pb-2">
                <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-gray-100 dark:bg-[#161b22] rounded-xl" />
                        <div className="space-y-2">
                            <div className="h-2 w-20 bg-gray-100 dark:bg-[#161b22] rounded-full" />
                            <div className="h-4 w-32 bg-gray-200 dark:bg-[#21262d] rounded-full" />
                        </div>
                    </div>
                    <div className="h-6 w-16 bg-gray-100 dark:bg-[#161b22] rounded-lg" />
                </div>
            </div>
            <CardContent className="px-3 pb-4 space-y-3">
                <div className="p-3 bg-slate-50 dark:bg-[#161b22] rounded-xl space-y-2">
                    <div className="h-3 w-full bg-gray-200 dark:bg-[#21262d] rounded-full" />
                    <div className="h-3 w-[90%] bg-gray-200 dark:bg-[#21262d] rounded-full" />
                    <div className="h-3 w-[70%] bg-gray-200 dark:bg-[#21262d] rounded-full" />
                </div>
            </CardContent>
        </Card>
    );
}