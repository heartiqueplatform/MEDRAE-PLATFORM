import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    ArrowLeft, ChevronRight, ChevronLeft, Calendar, Clock,
    Flame, GraduationCap, Sparkles, Check, AlertTriangle,
    Target, Zap, TrendingUp,
} from 'lucide-react';
import { createPlan } from '../api';

const DASHBOARD_CACHE_KEY = 'nsc_dashboard_cache_v1';
const CHECKLIST_CACHE_KEY = 'nsc_checklist_cache_v1';
const PERFORMANCE_CACHE_KEY = 'nsc_performance_cache_v1';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const INTENSITIES: { id: 'light' | 'balanced' | 'intense'; label: string; perDay: string; icon: any }[] = [
    { id: 'light', label: 'Light', perDay: '1 unit/day', icon: Target },
    { id: 'balanced', label: 'Balanced', perDay: '2 units/day', icon: Zap },
    { id: 'intense', label: 'Intense', perDay: '3 units/day', icon: Flame },
];
const MINUTE_CHOICES = [30, 45, 60, 90, 120, 180];

function isoToday() { return new Date().toISOString().slice(0, 10); }
function isoPlusDays(n: number) {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return d.toISOString().slice(0, 10);
}
function daysBetween(a: string, b: string) {
    const ms = new Date(b + 'T00:00:00').getTime() - new Date(a + 'T00:00:00').getTime();
    return Math.round(ms / 86_400_000);
}
function formatDate(iso: string) {
    try {
        return new Date(iso + 'T00:00:00').toLocaleDateString('en-US', {
            month: 'short', day: 'numeric', year: 'numeric',
        });
    } catch { return iso; }
}

export default function NscOnboardingPage() {
    const navigate = useNavigate();
    const [step, setStep] = useState<1 | 2 | 3>(1);
    const [examDate, setExamDate] = useState(isoPlusDays(90));
    const [startDate, setStartDate] = useState(isoToday());
    const [studyDays, setStudyDays] = useState<number[]>([1, 2, 3, 4, 5]);
    const [dailyMinutes, setDailyMinutes] = useState(60);
    const [intensity, setIntensity] = useState<'light' | 'balanced' | 'intense'>('balanced');
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState<string | null>(null);

    const daysToExam = useMemo(() => {
        if (!examDate || !startDate) return 0;
        return Math.max(0, daysBetween(startDate, examDate));
    }, [examDate, startDate]);

    const availableStudyDays = useMemo(() => {
        if (!startDate || !examDate || studyDays.length === 0) return 0;
        let count = 0;
        const cursor = new Date(startDate + 'T00:00:00');
        const end = new Date(examDate + 'T00:00:00');
        while (cursor < end) {
            if (studyDays.includes(cursor.getDay())) count++;
            cursor.setDate(cursor.getDate() + 1);
        }
        return count;
    }, [startDate, examDate, studyDays]);

    const examIsTooSoon = daysToExam > 0 && daysToExam < 7;
    const examIsFar = daysToExam > 180;

    function validateStep1(): string | null {
        if (!examDate) return 'Pick an exam date';
        if (!startDate) return 'Pick a start date';
        if (daysBetween(startDate, examDate) <= 0) return 'Exam date must be after start date';
        if (daysBetween(isoToday(), examDate) > 730) return 'Exam date is too far in the future';
        return null;
    }
    function validateStep2(): string | null {
        if (studyDays.length === 0) return 'Pick at least one study day';
        if (availableStudyDays === 0) return 'No study days fall before your exam';
        return null;
    }

    function next() {
        setErr(null);
        if (step === 1) {
            const v = validateStep1();
            if (v) { setErr(v); return; }
            setStep(2); return;
        }
        if (step === 2) {
            const v = validateStep2();
            if (v) { setErr(v); return; }
            setStep(3); return;
        }
    }
    function back() {
        setErr(null);
        if (step === 1) { navigate('/Medrae-quizzes'); return; }
        setStep((s) => (s === 3 ? 2 : 1));
    }

    async function submit() {
        setBusy(true); setErr(null);
        try {
            await createPlan({
                exam_date: examDate,
                start_date: startDate,
                study_days: studyDays.slice().sort((a, b) => a - b),
                excluded_dates: [],
                daily_minutes: dailyMinutes,
                intensity,
                include_pillars: [],
            });
            // Invalidate ALL NSC caches so next open refetches fresh plan
            try {
                localStorage.removeItem(DASHBOARD_CACHE_KEY);
                localStorage.removeItem(CHECKLIST_CACHE_KEY);
                localStorage.removeItem(PERFORMANCE_CACHE_KEY);
            } catch { }
            navigate('/nsc', { replace: true });
        } catch (e: any) {
            setErr(e?.message ?? 'Could not build your plan');
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="fixed inset-0 flex flex-col bg-background">
            {/* Header — flat, no border */}
            <header className="shrink-0 bg-background/95 backdrop-blur z-10">
                <div className="px-3 md:px-5 py-2.5 flex items-center gap-2">
                    <button
                        onClick={back}
                        className="p-2 -ml-1 rounded-full hover:bg-muted transition-colors"
                        aria-label="Back"
                    >
                        <ArrowLeft className="w-5 h-5" />
                    </button>
                    <div className="min-w-0 flex-1">
                        <h1 className="text-base font-bold truncate leading-tight">
                            Set up your plan
                        </h1>
                        <p className="text-[11px] text-muted-foreground truncate">
                            Step {step} of 3 · {step === 1 ? 'Dates' : step === 2 ? 'Study habits' : 'Review'}
                        </p>
                    </div>
                </div>
                {/* Progress bar */}
                <div className="h-0.5 bg-muted">
                    <div
                        className="h-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-300"
                        style={{ width: `${(step / 3) * 100}%` }}
                    />
                </div>
            </header>

            {/* Body */}
            <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
                <div className="px-3 md:px-6 py-4 md:py-6 max-w-md lg:max-w-lg mx-auto">

                    {/* ── STEP 1 — dates ── */}
                    {step === 1 && (
                        <div className="space-y-4">
                            <div className="flex items-start gap-3 p-3 rounded-xl bg-indigo-600/10">
                                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                                    <Calendar className="w-4 h-4" />
                                </div>
                                <div>
                                    <p className="text-sm font-bold">When is your NCK exam?</p>
                                    <p className="text-[11px] text-muted-foreground mt-0.5">
                                        We'll build a schedule from today until your exam.
                                    </p>
                                </div>
                            </div>

                            <label className="block">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                                    Exam date
                                </span>
                                <input
                                    type="date"
                                    value={examDate}
                                    onChange={(e) => setExamDate(e.target.value)}
                                    className="mt-1 w-full h-12 rounded-xl bg-muted/50
                                               px-3 text-sm font-semibold
                                               border-0 outline-none focus:ring-0
                                               focus:bg-muted"
                                />
                            </label>

                            <label className="block">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                                    Start date
                                </span>
                                <input
                                    type="date"
                                    value={startDate}
                                    onChange={(e) => setStartDate(e.target.value)}
                                    className="mt-1 w-full h-12 rounded-xl bg-muted/50
                                               px-3 text-sm font-semibold
                                               border-0 outline-none focus:ring-0
                                               focus:bg-muted"
                                />
                            </label>

                            {daysToExam > 0 && (
                                <div className="rounded-xl bg-muted/30 p-3">
                                    <div className="flex items-center justify-between">
                                        <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                                            Preparation window
                                        </span>
                                        <span className="text-sm font-bold tabular-nums">{daysToExam} days</span>
                                    </div>
                                    {examIsTooSoon && (
                                        <div className="mt-2 flex items-start gap-2 text-amber-600">
                                            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                                            <p className="text-[11px] leading-snug">
                                                Tight timeline. We'll prioritize high-yield units.
                                            </p>
                                        </div>
                                    )}
                                    {examIsFar && (
                                        <div className="mt-2 flex items-start gap-2 text-blue-600">
                                            <Clock className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                                            <p className="text-[11px] leading-snug">
                                                You have plenty of time — consider starting ~90 days before your exam.
                                            </p>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {/* ── STEP 2 — habits ── */}
                    {step === 2 && (
                        <div className="space-y-4">
                            <div className="flex items-start gap-3 p-3 rounded-xl bg-indigo-600/10">
                                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                                    <Clock className="w-4 h-4" />
                                </div>
                                <div>
                                    <p className="text-sm font-bold">How do you like to study?</p>
                                    <p className="text-[11px] text-muted-foreground mt-0.5">
                                        We'll fit the schedule around your week.
                                    </p>
                                </div>
                            </div>

                            {/* Study days */}
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
                                    Study days
                                </p>
                                <div className="grid grid-cols-7 gap-1.5">
                                    {DAY_LABELS.map((label, idx) => {
                                        const active = studyDays.includes(idx);
                                        return (
                                            <button
                                                key={idx}
                                                onClick={() => {
                                                    setStudyDays((prev) =>
                                                        prev.includes(idx)
                                                            ? prev.filter((d) => d !== idx)
                                                            : [...prev, idx]
                                                    );
                                                }}
                                                className={`h-11 rounded-xl text-[11px] font-bold transition-all
                                                    ${active
                                                        ? 'bg-indigo-600 text-white'
                                                        : 'bg-muted/50 text-muted-foreground hover:bg-muted'
                                                    }`}
                                            >
                                                {label}
                                            </button>
                                        );
                                    })}
                                </div>
                                <p className="text-[10px] text-muted-foreground mt-1.5">
                                    {availableStudyDays} study day{availableStudyDays === 1 ? '' : 's'} before your exam
                                </p>
                            </div>

                            {/* Daily time */}
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
                                    Daily study time
                                </p>
                                <div className="grid grid-cols-3 gap-1.5">
                                    {MINUTE_CHOICES.map((m) => {
                                        const active = dailyMinutes === m;
                                        return (
                                            <button
                                                key={m}
                                                onClick={() => setDailyMinutes(m)}
                                                className={`h-11 rounded-xl text-sm font-bold transition-all
                                                    ${active
                                                        ? 'bg-indigo-600 text-white'
                                                        : 'bg-muted/50 text-muted-foreground hover:bg-muted'
                                                    }`}
                                            >
                                                {m}m
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Intensity */}
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
                                    Intensity
                                </p>
                                <div className="space-y-1.5">
                                    {INTENSITIES.map((it) => {
                                        const active = intensity === it.id;
                                        const Icon = it.icon;
                                        return (
                                            <button
                                                key={it.id}
                                                onClick={() => setIntensity(it.id)}
                                                className={`w-full h-14 rounded-xl px-3 flex items-center gap-3 transition-all
                                                    ${active
                                                        ? 'bg-indigo-600 text-white'
                                                        : 'bg-muted/50 hover:bg-muted'
                                                    }`}
                                            >
                                                <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0
                                                    ${active ? 'bg-white/20' : 'bg-indigo-600/10'}`}>
                                                    <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-indigo-600'}`} />
                                                </div>
                                                <div className="text-left flex-1">
                                                    <p className="text-sm font-bold">{it.label}</p>
                                                    <p className={`text-[10px] ${active ? 'text-white/80' : 'text-muted-foreground'}`}>
                                                        {it.perDay}
                                                    </p>
                                                </div>
                                                <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0
                                                    ${active ? 'border-white bg-white/20' : 'border-muted-foreground/40'}`}>
                                                    {active && <Check className="w-3 h-3" />}
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ── STEP 3 — review ── */}
                    {step === 3 && (
                        <div className="space-y-3">
                            <div className="flex items-start gap-3 p-3 rounded-xl bg-indigo-600/10">
                                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                                    <Sparkles className="w-4 h-4" />
                                </div>
                                <div>
                                    <p className="text-sm font-bold">Looks good?</p>
                                    <p className="text-[11px] text-muted-foreground mt-0.5">
                                        Review your plan before we build it.
                                    </p>
                                </div>
                            </div>

                            <div className="rounded-xl bg-muted/30 overflow-hidden">
                                <Row icon={<Calendar className="w-4 h-4" />} label="Exam date" value={formatDate(examDate)} />
                                <Row icon={<Calendar className="w-4 h-4" />} label="Start" value={formatDate(startDate)} />
                                <Row icon={<Clock className="w-4 h-4" />} label="Study days" value={`${studyDays.length} per week`} />
                                <Row icon={<Clock className="w-4 h-4" />} label="Daily time" value={`${dailyMinutes} min`} />
                                <Row icon={<Flame className="w-4 h-4" />} label="Intensity" value={intensity} />
                                <Row icon={<GraduationCap className="w-4 h-4" />} label="Available days" value={`${availableStudyDays} days`} />
                            </div>

                            {/* Summary stats */}
                            <div className="grid grid-cols-2 gap-2">
                                <div className="rounded-xl bg-muted/30 p-3">
                                    <div className="flex items-center gap-1 text-indigo-500 mb-1">
                                        <TrendingUp className="w-3.5 h-3.5" />
                                        <span className="text-[10px] font-bold uppercase tracking-wider">Pace</span>
                                    </div>
                                    <p className="text-base font-bold tabular-nums">
                                        {availableStudyDays > 0
                                            ? Math.ceil(167 / availableStudyDays)
                                            : 0}
                                        <span className="text-xs font-semibold text-muted-foreground"> units/day</span>
                                    </p>
                                    <p className="text-[10px] text-muted-foreground mt-0.5">
                                        to finish 167 units
                                    </p>
                                </div>
                                <div className="rounded-xl bg-muted/30 p-3">
                                    <div className="flex items-center gap-1 text-emerald-500 mb-1">
                                        <Target className="w-3.5 h-3.5" />
                                        <span className="text-[10px] font-bold uppercase tracking-wider">Total time</span>
                                    </div>
                                    <p className="text-base font-bold tabular-nums">
                                        {Math.round((availableStudyDays * dailyMinutes) / 60)}
                                        <span className="text-xs font-semibold text-muted-foreground"> hrs</span>
                                    </p>
                                    <p className="text-[10px] text-muted-foreground mt-0.5">
                                        across the window
                                    </p>
                                </div>
                            </div>

                            <p className="text-[11px] text-muted-foreground leading-snug px-1">
                                We'll distribute all 167 checklist units across your available days,
                                prioritising high-yield topics first. You can change this later.
                            </p>
                        </div>
                    )}

                    {err && (
                        <div className="mt-3 flex items-start gap-2 rounded-xl bg-rose-500/10 px-3 py-2 text-rose-600">
                            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                            <p className="text-[11px]">{err}</p>
                        </div>
                    )}
                </div>
            </main>

            {/* Footer nav — flat, no border */}
            <footer className="shrink-0 bg-background/95 backdrop-blur px-3 py-2.5">
                <div className="max-w-md lg:max-w-lg mx-auto flex gap-2">
                    <button
                        onClick={back}
                        className="h-11 px-4 rounded-xl bg-muted/50 hover:bg-muted
                                   text-sm font-bold active:scale-[0.97] transition-all
                                   flex items-center gap-1"
                    >
                        <ChevronLeft className="w-4 h-4" />
                        Back
                    </button>
                    {step < 3 ? (
                        <button
                            onClick={next}
                            className="flex-1 h-11 rounded-xl bg-indigo-600 text-white text-sm font-bold
                                       active:scale-[0.98] transition-transform flex items-center justify-center gap-1"
                        >
                            Continue
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    ) : (
                        <button
                            onClick={submit}
                            disabled={busy}
                            className="flex-1 h-11 rounded-xl bg-indigo-600 text-white text-sm font-bold
                                       active:scale-[0.98] transition-transform disabled:opacity-60
                                       flex items-center justify-center gap-1.5"
                        >
                            {busy ? (
                                <>
                                    <div className="w-3.5 h-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                                    Building your plan…
                                </>
                            ) : (
                                <>
                                    <Sparkles className="w-4 h-4" />
                                    Build my plan
                                </>
                            )}
                        </button>
                    )}
                </div>
            </footer>
        </div>
    );
}

function Row({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
    return (
        <div className="px-3 py-2.5 flex items-center gap-2 hover:bg-muted/30 transition-colors">
            <span className="text-muted-foreground shrink-0">{icon}</span>
            <span className="text-[12px] text-muted-foreground flex-1">{label}</span>
            <span className="text-[12px] font-bold capitalize">{value}</span>
        </div>
    );
}