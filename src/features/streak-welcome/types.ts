
export type EmotionType =
    | "motivated" | "stressed" | "happy" | "focused" | "tired"
    | "confused" | "excited" | "calm" | "anxious" | "grateful";

export interface StudentMessage {
    id: string;
    user_id: string;
    display_name: string;
    message: string;
    emotion_type: EmotionType;
    is_anonymous: boolean;
    likes_count: number;
    created_at: string;
    avatar_url: string | null;
    reply_count?: number;
    pending?: boolean;
}

export interface MessageReply {
    id: string;
    message_id: string;
    user_id: string;
    display_name: string;
    reply_text: string;
    is_anonymous: boolean;
    likes_count: number;
    created_at: string;
    avatar_url: string | null;
    pending?: boolean;
}

export interface QueuedPost {
    localId: string;
    user_id: string;
    message: string;
    emotion_type: EmotionType;
    is_anonymous: boolean;
    created_at: string;
}

export interface QueuedReply {
    localId: string;
    message_id: string;
    user_id: string;
    reply_text: string;
    is_anonymous: boolean;
    created_at: string;
}

export interface QueuedLike {
    type?: "message" | "reply";
    messageId: string;
    queuedAt: number;
}

export type WelcomeWindow = "morning" | "evening" | "night";