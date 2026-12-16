// src/pages/grouppay/parts/Header.tsx

import { memo } from 'react';
import { ChevronLeft } from 'lucide-react';
import { tap } from './helpers';

interface HeaderProps {
    loading: boolean;
    groupName?: string;
    subtitle: string;
    onBack: () => void;
}

export const Header = memo(function Header({ loading, groupName, subtitle, onBack }: HeaderProps) {
    return (
        <header className="shrink-0 flex items-center gap-2 px-2 h-14 bg-white dark:bg-[#0d1117] border-0 z-30 safe-top">
            <button
                onClick={() => { tap(); onBack(); }}
                aria-label="Go back"
                className="h-10 w-10 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 active:bg-slate-100 dark:active:bg-white/5"
                style={{ touchAction: 'manipulation' }}
            >
                <ChevronLeft className="h-5 w-5" strokeWidth={2.5} />
            </button>
            <div className="flex-1 min-w-0">
                <h1 className="text-base font-bold leading-tight truncate text-slate-900 dark:text-white">
                    {loading ? 'Loading group…' : groupName ?? 'Group'}
                </h1>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate">
                    {subtitle}
                </p>
            </div>
        </header>
    );
});