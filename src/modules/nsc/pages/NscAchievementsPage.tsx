import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Award, Lock, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';

const CACHE_KEY = 'nsc_achievements_cache_v1';

const DEFS: { code: string; title: string; desc: string; icon: string }[] = [
    { code: 'first_question', title: 'First Steps', desc: 'Answer your first question', icon: '🎯' },
    { code: 'first_unit', title: 'Unit Cleared', desc: 'Complete your first revision unit', icon: '📘' },
    { code: 'first_100', title: 'Century', desc: '100 unique questions attempted', icon: '💯' },
    { code: 'first_500', title: 'Half K', desc: '500 unique questions attempted', icon: '🔥' },
    { code: 'first_1000', title: 'Kilo Club', desc: '1,000 unique questions attempted', icon: '🏅' },
    { code: 'streak_5', title: 'Five Day Flame', desc: '5-day study streak', icon: '🕯️' },
    { code: 'streak_14', title: 'Two Weeks Strong', desc: '14-day study streak', icon: '⚡' },
    { code: 'first_pillar', title: 'Pillar Master', desc: 'Complete your first full pillar', icon: '🏛️' },
    { code: 'half_complete', title: 'Halfway There', desc: 'Complete 50% of all units', icon: '🌗' },
    { code: 'three_quarter', title: 'Final Stretch', desc: 'Complete 75% of all units', icon: '🌖' },
    { code: 'all_complete', title: 'Journey Complete', desc: 'Complete every revision unit', icon: '👑' },
];

type Awarded = Record<string, string>;

function readCache(): Awarded {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}'); } catch { return {}; }
}
function writeCache(map: Awarded) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(map)); } catch { }
}

export default function NscAchievementsPage() {
    const navigate = useNavigate();
    const [awarded, setAwarded] = useState<Awarded>(() => readCache());
    const [refreshing, setRefreshing] = useState(false);
    const mounted = useRef(true);

    const load = useCallback(async (silent: boolean) => {
        if (!silent) setRefreshing(true);
        try {
            const { data, error } = await supabase
                .from('revision_achievements')
                .select('code, awarded_at');
            if (error) throw error;
            const map: Awarded = {};
            (data ?? []).forEach((r: any) => { map[r.code] = r.awarded_at; });
            if (!mounted.current) return;
            setAwarded(map);
            writeCache(map);
        } catch { /* silent */ }
        finally { if (mounted.current) setRefreshing(false); }
    }, []);

    useEffect(() => {
        mounted.current = true;
        load(Object.keys(awarded).length > 0);
        return () => { mounted.current = false; };
    }, [load]);

    const unlocked = useMemo(() => Object.keys(awarded).length, [awarded]);

    return (
        <div className="fixed inset-0 flex flex-col bg-background">
            <header className="shrink-0 border-b border-border bg-background/95 backdrop-blur z-10">
                <div className="px-3 py-2.5 flex items-center gap-2">
                    <button
                        onClick={() => navigate('/nsc')}
                        className="p-2 -ml-1 rounded-full hover:bg-muted transition-colors"
                        aria-label="Back"
                    >
                        <ArrowLeft className="w-5 h-5" />
                    </button>
                    <div className="min-w-0 flex-1">
                        <h1 className="text-base font-bold truncate leading-tight">Achievements</h1>
                        <p className="text-[11px] text-muted-foreground truncate tabular-nums">
                            {unlocked} of {DEFS.length} unlocked
                        </p>
                    </div>
                    {refreshing && (
                        <div className="w-3.5 h-3.5 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
                    )}
                </div>
            </header>
            <main className="flex-1 min-h-0 overflow-y-auto">
                <div className="px-3 py-3 max-w-2xl mx-auto space-y-2">
                    {DEFS.map((d) => {
                        const date = awarded[d.code];
                        const isUnlocked = !!date;
                        return (
                            <div
                                key={d.code}
                                className={`rounded-2xl border border-border p-3 flex items-center gap-3
                  ${isUnlocked
                                        ? 'bg-white dark:bg-[#161b22]'
                                        : 'bg-muted/40 dark:bg-[#161b22]/40 opacity-70'
                                    }`}
                            >
                                <div className={`w-11 h-11 rounded-xl flex items-center justify-center text-xl shrink-0
                  ${isUnlocked
                                        ? 'bg-gradient-to-br from-amber-400 to-orange-600'
                                        : 'bg-muted dark:bg-white/[0.06]'
                                    }`}>
                                    {isUnlocked ? d.icon : <Lock className="w-5 h-5 text-muted-foreground" />}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-[13px] font-bold truncate">{d.title}</p>
                                    <p className="text-[11px] text-muted-foreground truncate">{d.desc}</p>
                                    {isUnlocked && date && (
                                        <p className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums flex items-center gap-1">
                                            <CheckCircle2 className="w-3 h-3" />
                                            Unlocked {new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                                        </p>
                                    )}
                                </div>
                                {isUnlocked && <Award className="w-4 h-4 text-amber-500 shrink-0" />}
                            </div>
                        );
                    })}
                    <div className="h-4" />
                </div>
            </main>
        </div>
    );
}