export type NscPriority = 'extreme' | 'very_high' | 'high' | 'moderate' | 'low';

export type NscPlan = {
    id: string;
    user_id: string;
    exam_date: string;
    start_date: string;
    study_days: number[];
    excluded_dates: string[];
    daily_minutes: number;
    intensity: 'light' | 'balanced' | 'intense';
    include_pillars: string[];
    status: 'active' | 'completed' | 'archived';
};

export type NscPillarStat = {
    id: string;
    slug: string;
    name: string;
    total_units: number;
    completed_units: number;
    mastered_units: number;
    unique_attempted: number;
    total_responses: number;
    accuracy_pct: number;
};

export type NscPlanItem = {
    id: string;
    scheduled_date: string;
    status: 'pending' | 'in_progress' | 'completed' | 'skipped';
    target_snapshot: number;
    priority_snapshot: NscPriority;
    estimated_minutes: number;
    quiz_id: string;
    quiz_title?: string;
    unit?: string;
    course?: string;
    pillar_name: string;
    pillar_slug: string;
    mastery_threshold_pct?: number;
    unique_attempted?: number;
    accuracy_pct?: number;
    is_target_reached?: boolean;
};

export type NscDashboard = {
    plan: NscPlan | null;
    today: string;
    totals: {
        unique_attempted: number;
        total_responses: number;
        correct_responses: number;
        incorrect_responses: number;
        accuracy_pct: number;
        units_completed: number;
        units_mastered: number;
        units_in_progress: number;
        units_total: number;
    };
    pillars: NscPillarStat[];
    today_items: NscPlanItem[];
    upcoming: NscPlanItem[];
    streak_days: number;
};

export type NscChecklistEntry = {
    pillar_slug: string;
    pillar_name: string;
    display_order: number;
    entry_id: string;
    quiz_id: string;
    priority: NscPriority;
    recommended_target: number;
    mastery_threshold_pct: number;
    estimated_minutes: number;
    quiz_title: string;
    unit: string;
    course: string | null;
    block: string | null;
    question_count: number;
    unique_attempted: number;
    total_responses: number;
    correct_responses: number;
    accuracy_pct: number;
    is_target_reached: boolean;
    is_mastered: boolean;
    last_activity_at: string | null;
    remaining_target: number;
    status: 'not_started' | 'in_progress' | 'completed' | 'mastered';
};

export type NscPerformance = {
    by_pillar: Array<{
        slug: string;
        name: string;
        unique_attempted: number;
        total_responses: number;
        correct: number;
        incorrect: number;
        accuracy_pct: number;
    }>;
    by_unit: Array<{
        quiz_id: string;
        quiz_title: string;
        unit: string;
        unique_attempted: number;
        total_responses: number;
        accuracy_pct: number;
    }>;
    weak_units: Array<{
        quiz_id: string;
        quiz_title: string;
        unit: string;
        accuracy_pct: number;
        total_responses: number;
    }>;
    trend_30d: Array<{ day: string; responses: number; accuracy_pct: number }>;
};

export type NscWeeklyWrapped = {
    week_start: string;
    week_end: string;
    questions_attempted: number;
    correct_responses: number;
    incorrect_responses: number;
    unique_questions: number;
    accuracy_pct: number;
    study_days: number;
    strongest_pillar: string | null;
    weakest_pillar: string | null;
};