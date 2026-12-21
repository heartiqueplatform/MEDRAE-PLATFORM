import type { EmotionType } from "./types";

export const TEST_MODE_ALWAYS_SHOW_WELCOME = false;

export const STREAK_TTL_MS = 6 * 60 * 60 * 1000;
export const REFERRAL_TTL_MS = 12 * 60 * 60 * 1000;
export const MESSAGES_CACHE_TTL_MS = 60 * 60 * 1000;
export const REPLIES_CACHE_TTL_MS = 60 * 60 * 1000;
export const FETCH_TIMEOUT_MS = 5000;

export const MESSAGES_CACHE_KEY = "emotion_messages_cache_v4";
export const REPLIES_CACHE_KEY = "emotion_replies_cache_v1";
export const STREAK_CACHE_KEY = "streak_cache";
export const BEST_STREAK_CACHE_KEY = "best_streak_cache";
export const REFERRAL_CACHE_KEY = "referral_cache_v1";
export const QUEUED_POSTS_KEY = "emotion_queued_posts_v1";
export const QUEUED_REPLIES_KEY = "emotion_queued_replies_v1";
export const QUEUED_LIKES_KEY = "emotion_queued_likes_v1";

export const SHARE_IMAGE_PATH = "/medraeshare.jpeg";

export const EMOTION_CONFIG: Record<EmotionType, { emoji: string; label: string }> = {
    motivated: { emoji: "🔥", label: "Motivated" },
    stressed: { emoji: "😰", label: "Stressed" },
    happy: { emoji: "😊", label: "Happy" },
    focused: { emoji: "🎯", label: "Focused" },
    tired: { emoji: "😴", label: "Tired" },
    confused: { emoji: "🤔", label: "Confused" },
    excited: { emoji: "✨", label: "Excited" },
    calm: { emoji: "🌊", label: "Calm" },
    anxious: { emoji: "😥", label: "Anxious" },
    grateful: { emoji: "🙏", label: "Grateful" },
};

export const ENCOURAGEMENT = [
    "Your flame is burning bright.",
    "Consistency compounds.",
    "You showed up. That matters.",
    "Day by day, you are building something.",
    "The streak is yours.",
    "Small steps. Real progress.",
];

export const DEFAULT_MESSAGES = [
    {
        id: "default-1",
        user_id: "system",
        display_name: "Medrae Community",
        message: "Be the first to share how you are feeling today.",
        emotion_type: "motivated" as EmotionType,
        is_anonymous: true,
        likes_count: 0,
        created_at: new Date().toISOString(),
        avatar_url: null,
        reply_count: 0,
    },
];

// Context-aware reply composer placeholders, keyed by the post's emotion.
export const REPLY_PLACEHOLDER: Record<EmotionType, string> = {
    motivated: "Cheer them on…",
    stressed: "Send a little encouragement…",
    happy: "Share their joy…",
    focused: "Tell them to keep going…",
    tired: "Offer a kind word…",
    confused: "Give a helpful hint…",
    excited: "Celebrate with them…",
    calm: "Say something peaceful…",
    anxious: "Reassure them…",
    grateful: "Let them know you feel it too…",
};

export const BLOCKED_ROUTES = [
    "/", "/login", "/register", "/signup", "/reset-password",
    "/forgot-password", "/privacy", "/terms", "/auth",
];