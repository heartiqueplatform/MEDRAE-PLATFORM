// src/pages/contribute/components/ContributionSkeleton.tsx

export function ContributionSkeleton() {
    return (
        <div className="h-[100dvh] w-full flex flex-col bg-slate-50 dark:bg-[#0d1117] overflow-hidden">
            {/* Header — mirrors real header: px-4, h-14, gap-3 */}
            <header className="shrink-0 flex items-center gap-3 px-4 h-14
                               bg-white dark:bg-[#0d1117]
                               z-30 safe-top">
                <div className="h-10 w-10 -ml-1 rounded-full
                                bg-slate-100 dark:bg-white/[0.06]
                                animate-pulse" />
                <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="h-3.5 w-40 rounded-md
                                    bg-slate-200/70 dark:bg-white/[0.08]
                                    animate-pulse" />
                    <div className="h-2.5 w-56 rounded-md
                                    bg-slate-200/60 dark:bg-white/[0.06]
                                    animate-pulse" />
                </div>
            </header>

            {/* Body — mirrors real container: px-4 pt-5 pb-24 space-y-5 */}
            <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar overscroll-contain">
                <div className="w-full max-w-2xl mx-auto px-4 pt-5 pb-24 space-y-5 animate-pulse">

                    {/* Step indicator */}
                    <div className="flex items-center gap-2 px-1">
                        {[0, 1, 2, 3].map((i) => (
                            <div key={i} className="flex-1 flex items-center gap-2">
                                <div className="h-7 w-7 rounded-full
                                                bg-slate-200/70 dark:bg-white/[0.08]" />
                                {i < 3 && (
                                    <div className="flex-1 h-1 rounded-full
                                                    bg-slate-200/70 dark:bg-white/[0.08]" />
                                )}
                            </div>
                        ))}
                    </div>

                    {/* Mode cards / meta card */}
                    <div className="rounded-2xl bg-slate-100/60 dark:bg-white/[0.04] p-4 space-y-3">
                        <div className="h-4 w-1/3 rounded-md bg-slate-200/70 dark:bg-white/[0.08]" />
                        <div className="h-3 w-2/3 rounded-md bg-slate-200/60 dark:bg-white/[0.06]" />
                        <div className="h-20 rounded-xl bg-slate-200/50 dark:bg-white/[0.05]" />
                    </div>

                    {/* Questions block */}
                    <div className="rounded-2xl bg-slate-100/60 dark:bg-white/[0.04] p-4 space-y-3">
                        <div className="h-4 w-1/4 rounded-md bg-slate-200/70 dark:bg-white/[0.08]" />
                        <div className="space-y-2">
                            <div className="h-11 rounded-xl bg-slate-200/50 dark:bg-white/[0.05]" />
                            <div className="h-11 rounded-xl bg-slate-200/50 dark:bg-white/[0.05]" />
                            <div className="h-11 rounded-xl bg-slate-200/50 dark:bg-white/[0.05]" />
                            <div className="h-11 rounded-xl bg-slate-200/50 dark:bg-white/[0.05]" />
                        </div>
                    </div>

                    {/* Action row */}
                    <div className="flex gap-3 pt-1">
                        <div className="h-11 w-24 rounded-xl bg-slate-200/60 dark:bg-white/[0.06]" />
                        <div className="h-11 flex-1 rounded-xl bg-slate-200/60 dark:bg-white/[0.06]" />
                    </div>

                </div>
            </main>
        </div>
    );
}