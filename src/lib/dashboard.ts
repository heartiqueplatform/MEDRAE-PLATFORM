// src/lib/dashboard.ts
export function dashboardUrlFor(role?: string | null): string {
    const r = (role ?? "").trim().toLowerCase();
    if (r === "tutor") return "/dashboard/tutor";
    if (r === "staff") return "/dashboard/staff";
    if (r === "student") return "/dashboard/student";
    return "/dashboard";
}