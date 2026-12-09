import { supabase } from '@/lib/supabaseClient';
import type {
    NscDashboard,
    NscChecklistEntry,
    NscPerformance,
    NscWeeklyWrapped,
} from './types';

export async function getDashboard(): Promise<NscDashboard> {
    const { data, error } = await supabase.rpc('nsc_get_dashboard');
    if (error) throw error;
    return data as NscDashboard;
}

export async function getChecklist(): Promise<NscChecklistEntry[]> {
    const { data, error } = await supabase.rpc('nsc_get_checklist');
    if (error) throw error;
    return (data ?? []) as NscChecklistEntry[];
}

export async function getPerformance(): Promise<NscPerformance> {
    const { data, error } = await supabase.rpc('nsc_get_performance');
    if (error) throw error;
    return data as NscPerformance;
}

export async function createPlan(input: {
    exam_date: string;
    start_date: string;
    study_days: number[];
    excluded_dates: string[];
    daily_minutes: number;
    intensity: 'light' | 'balanced' | 'intense';
    include_pillars: string[];
}): Promise<NscDashboard> {
    const { data, error } = await supabase.rpc('nsc_create_plan', {
        p_exam_date: input.exam_date,
        p_start_date: input.start_date,
        p_study_days: input.study_days,
        p_excluded_dates: input.excluded_dates,
        p_daily_minutes: input.daily_minutes,
        p_intensity: input.intensity,
        p_include_pillars: input.include_pillars,
    });
    if (error) throw error;
    return data as NscDashboard;
}

export async function getWeeklyWrapped(weekStart: string): Promise<NscWeeklyWrapped> {
    const { data, error } = await supabase.rpc('nsc_get_or_create_weekly_wrapped', {
        p_week_start: weekStart,
    });
    if (error) throw error;
    return data as NscWeeklyWrapped;
}

export async function getPreexamWrapped(): Promise<any> {
    const { data, error } = await supabase.rpc('nsc_get_preexam_wrapped');
    if (error) throw error;
    return data;
}