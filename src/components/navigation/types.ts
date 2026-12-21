export interface DrawerItem {
    title: string;
    url: string;
    icon: any;
    badge?: string | number;
    iconTone?: IconTone;
    action?: "open_music_player";
    highlight?: "premium" | "upgrade";
}

export interface DrawerSectionDef {
    label: string;
    items: DrawerItem[];
}

export type IconTone =
    | "neutral" | "ai" | "learning" | "progress" | "practice" | "alert"
    | "communication" | "media" | "finance" | "system" | "people" | "content"
    | "premium";

export type UserRole = "student" | "tutor" | "staff";

export interface MobileDrawerProps {
    userRole?: UserRole;
    isOpen: boolean;
    setIsOpen: (open: boolean) => void;
    onInternalNavigate?: () => void;
}

export interface UserProfileSnapshot {
    name: string;
    email: string;
    role: string;
    avatar_url: string;
    streak: number;
}