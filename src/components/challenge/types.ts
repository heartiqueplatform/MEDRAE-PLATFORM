// src/components/challenge/types.ts

export interface CachedUser {
    user_id: string;
    name: string;
    username: string;
    avatar_url: string;
    is_online: boolean;
    is_pinned?: boolean;
    pinned_at?: number;
    institution?: string | null;
    is_same_school?: boolean;
}

export interface InviteCard {
    id: string;
    name: string;
    type: "whatsapp" | "link";
}

export type ChallengeTab =
    | "find"
    | "following"
    | "pinned"
    | "incoming"
    | "sent"
    | "completed";
export interface Challenge {
    id: string;
    from_user_id: string;
    to_user_id: string;
    question_ids: string[];
    score_to_beat: number;
    opponent_score?: number;
    winner_id?: string;
    status: string;
    completed_at?: string;
    from_user?: { name: string; username: string; avatar_url: string };
    to_user?: { name: string; username: string; avatar_url: string };
}