// src/components/assessment-notes/types.ts

export const SECTIONS = [
    {
        title: "Practical Assessments",
        subcategories: [
            "Nursing Care Assessment",
            "Immunization Assessment",
            "Mother in Labour Assessment",
            "Ward Management Assessment",
            "Baby at Risk Assessment",
            "Rural Assessment",
        ],
    },
    {
        title: "Case Studies",
        subcategories: [
            "Medical Case Study",
            "Surgical Case Study",
            "Paediatric Case Study",
            "Obstetric Case Study",
            "Community Health Case Study",
        ],
    },
    {
        title: "Research Project",
        subcategories: ["Research Project"],
    },
    {
        title: "Community Diagnosis",
        subcategories: ["Rural Community Diagnosis"],
    },
    {
        title: "School Health Visit",
        subcategories: ["School Health Visit"],
    },
    {
        title: "District Report Booklet",
        subcategories: ["District Report Booklet"],
    },
] as const;

export const CACHE_DURATION = 2 * 60 * 60 * 1000;

export const TUTOR_SUBSCRIPTION = {
    price: 1999,
    duration: "2 months",
    currency: "KES",
    features: [
        "Full access to all assessment notes",
        "Download for offline study",
        "Case studies & practical guides",
        "Institutional exam creation & management",
        "Free job posting across our site",
        "Student analytics dashboard",
        "Priority support",
    ],
};

export const STUDENT_SUBSCRIPTION = {
    price: 399,
    duration: "2 months",
    currency: "KES",
    features: [
        "Full access to all assessment notes",
        "Download for offline study",
        "Case studies & practical guides",
        "Research project templates",
        "Community diagnosis guides",
        "School health visit resources",
        "District report booklets",
    ],
};

export type AssessmentNote = {
    id: string;
    title: string;
    description: string | null;
    unit: string | null;
    block: string | null;
    course: string | null;
    institution: string | null;
    file_url: string;
    file_type: string;
    uploaded_by: string | null;
    created_at: string;
    tags: string[] | null;
    is_featured: boolean | null;
    is_public: boolean | null;
    download_count: number | null;
    view_count: number | null;
    approved: boolean | null;
    category: string | null;
    sub_category: string | null;
    visibility: string | null;
    usage_type: string | null;
    // Cache-only — merged from profiles by useAssessmentData.
    uploader_name?: string | null;
    uploader_avatar?: string | null;
    uploader_institution?: string | null;
};