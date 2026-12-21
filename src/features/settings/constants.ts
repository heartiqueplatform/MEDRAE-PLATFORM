export const PROFILE_CACHE_KEY = "settings_profile_cache_v1";
export const LEGACY_PROFILE_KEY = "userProfile";

export const SECURITY_QUESTIONS = [
    "What was your first pet's name?",
    "What is your mother's maiden name?",
    "What was the name of your first school?",
    "What is your favorite book?",
    "What city were you born in?",
    "What is your favorite color?",
    "What was your childhood nickname?",
    "What is the name of your favorite teacher?",
    "What is your favorite movie?",
    "What is the name of your best friend?",
];

export const EMPLOYMENT_OPTIONS = [
    { value: "full_time", label: "Full Time" },
    { value: "part_time", label: "Part Time" },
    { value: "contract", label: "Contract" },
    { value: "internship", label: "Internship" },
    { value: "volunteer", label: "Volunteer" },
    { value: "student", label: "Student" },
    { value: "unemployed", label: "Unemployed" },
];

export const LICENSE_STATUS_OPTIONS = [
    { value: "active", label: "Active" },
    { value: "expired", label: "Expired" },
    { value: "suspended", label: "Suspended" },
    { value: "pending_renewal", label: "Pending Renewal" },
];

export const CLOUDINARY = {
    cloudName: "dpj5vprwf",
    uploadPreset: "js1gxxdv",
};

export const ALLOWED_AVATAR_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];
export const MAX_AVATAR_SIZE = 10 * 1024 * 1024;