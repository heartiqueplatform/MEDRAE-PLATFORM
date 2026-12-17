// src/components/chatroom/list/helpers.ts
// Pure functions — no React. Safe to import anywhere.
import { LOCAL_AVATARS } from "../types";

export function fallbackAvatarIndex(unitCode: string | null | undefined): number {
    const code = typeof unitCode === "string" ? unitCode : "";
    let h = 0;
    for (let i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) | 0;
    return Math.abs(h) % LOCAL_AVATARS.length;
}

export function fallbackAvatarUrl(unitCode: string | null | undefined): string {
    return LOCAL_AVATARS[fallbackAvatarIndex(unitCode)];
}

export function initialsOf(title: string | null | undefined): string {
    const t = typeof title === "string" && title.trim() ? title.trim() : "U";
    return t.substring(0, 2).toUpperCase();
}

export function initialsOfPerson(name: string | null | undefined): string {
    const n = (name || "?").trim();
    if (!n) return "?";
    const parts = n.split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function letterOf(title: string | null | undefined): string {
    const t = (title || "").trim();
    if (!t) return "#";
    const c = t[0].toUpperCase();
    return /[A-Z]/.test(c) ? c : "#";
}

export const ROW_HEIGHT = 80;
export const BUDDY_ROW_HEIGHT = 64;