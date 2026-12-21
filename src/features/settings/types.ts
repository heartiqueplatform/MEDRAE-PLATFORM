export interface Profile {
    user_id?: string;
    name?: string;
    username?: string;
    email?: string;
    phone?: string;
    institution?: string;
    course?: string;
    block?: string;
    county?: string;
    bio?: string;
    role?: string;
    avatar_url?: string | null;
    reset_question?: string;
    reset_answer?: string;
    nck_number?: string;
    specialization?: string;
    years_experience?: number | null;
    workplace?: string;
    employment_type?: string;
    license_issue_date?: string;
    license_expiry_date?: string;
    license_status?: string;
    target_score?: number | null;
    [key: string]: any;
}

export interface RequiredField {
    key: string;
    label: string;
}