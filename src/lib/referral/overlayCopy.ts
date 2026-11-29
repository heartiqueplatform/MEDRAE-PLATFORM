// src/lib/referral/overlayCopy.ts
export type OverlayVariant =
    | "first_time"
    | "has_potential"
    | "streak_break"
    | "top_earner"
    | "classmate_nudge";

export interface OverlayContent {
    eyebrow: string;
    headline: string;
    sub: string;
    bullets: string[];          // ← simplified from { icon, text }[] to string[]
    primaryCta: string;
    secondaryCta: string;
    footerNote: string;
    socialProof?: string;
}

export const OVERLAY_COPY: Record<OverlayVariant, OverlayContent> = {
    first_time: {
        eyebrow: "Unclaimed coins",
        headline: "You're leaving money on the table.",
        sub: "Every classmate you invite earns you 200 MRC. They get 100 MRC free the moment they join. You haven't invited anyone yet, so that's 0 MRC you've left behind. That changes today.",
        bullets: [
            "200 MRC per confirmed friend, paid instantly",
            "Your friend gets 100 MRC on signup",
            "No cap. Stack rewards as long as you keep sharing.",
        ],
        primaryCta: "Invite my first classmate",
        secondaryCta: "Maybe later",
        footerNote: "Takes 10 seconds. They just need your link.",
        socialProof: "2,431 nurses have already earned from referrals",
    },

    has_potential: {
        eyebrow: "Keep the momentum",
        headline: "You're one invite away from a free week.",
        sub: "You've earned from referrals before, but the next friend is still unclaimed. Top referrers earn 200 MRC per friend, and that's real money in your wallet. One more share keeps the balance climbing.",
        bullets: [
            "Each friend earns you 200 MRC instantly",
            "Referrers with 5 or more invites earn twice as fast",
            "One share today could be 200 MRC by tonight",
        ],
        primaryCta: "Share my link again",
        secondaryCta: "Not now",
        footerNote: "Your last invite was 8 days ago. Your classmates are waiting.",
        socialProof: "Referrers who share weekly earn 3 times more",
    },

    streak_break: {
        eyebrow: "Streak paused",
        headline: "Your referral streak is cooling off.",
        sub: "You haven't invited anyone in over a week. The top 10 referrers on your campus share at least once a week. They're pulling ahead while your balance sits still. One message closes the gap.",
        bullets: [
            "Every day you wait is 200 MRC unclaimed",
            "Climb the leaderboard and win School Wars",
            "Your balance stops growing when you stop sharing",
        ],
        primaryCta: "Reclaim my spot",
        secondaryCta: "Dismiss",
        footerNote: "One message to your class WhatsApp group is all it takes.",
        socialProof: "Your campus referrers share twice as much as last month",
    },

    top_earner: {
        eyebrow: "You're in the top 5%",
        headline: "You're earning faster than 95% of nurses.",
        sub: "Your referral game is strong. But the number one referrer on your campus has one more invite than you. A single share closes the gap and puts you on top. You've earned this. Now finish it.",
        bullets: [
            "Campus leaderboard resets every month",
            "Each new friend means 200 MRC and bragging rights",
            "Top 3 referrers get a bonus badge",
        ],
        primaryCta: "Push to number one",
        secondaryCta: "I'm good",
        footerNote: "You're one invite away from the top spot.",
        socialProof: "Only 24 referrers in your tier, and you're number 3",
    },

    classmate_nudge: {
        eyebrow: "Your classmate just joined",
        headline: "Someone in your cohort earned 200 MRC today.",
        sub: "While you were studying, a classmate invited a friend and cashed in. Your invite link is still sitting there, unused. The good news is the bonus never expires. The better news is you can claim it right now.",
        bullets: [
            "3 people in your class joined via referrals this week",
            "One WhatsApp message earns you 200 MRC",
            "The bonus never expires, but the timing is now",
        ],
        primaryCta: "Claim my 200 MRC",
        secondaryCta: "Hide this",
        footerNote: "Your class is already cashing in. You're not.",
        socialProof: "87 referrals earned this week by your cohort",
    },
};