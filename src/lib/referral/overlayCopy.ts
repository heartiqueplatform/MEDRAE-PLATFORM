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
    bullets: string[];
    primaryCta: string;
    secondaryCta: string;
    footerNote: string;
    socialProof?: string;
}

export const OVERLAY_COPY: Record<OverlayVariant, OverlayContent> = {
    first_time: {
        eyebrow: "Your referral earnings are waiting",
        headline: "Turn your network into income.",
        sub: "Every classmate who joins through your link earns you 200 MRC, credited directly to your wallet. They receive 100 MRC free on signup. No limits, no approvals, no waiting periods. Your invitation code is active and ready to use.",
        bullets: [
            "200 MRC credited per confirmed referral",
            "Your friend receives 100 MRC on signup",
            "No monthly cap. No approval required.",
        ],
        primaryCta: "Open my referral dashboard",
        secondaryCta: "Remind me later",
        footerNote: "Your invite link is ready. Sharing takes less than a minute.",
        socialProof: "2,431 students have earned from referrals this month",
    },

    has_potential: {
        eyebrow: "Your next referral is ready to earn",
        headline: "One share. Two hundred MRC.",
        sub: "You've earned from referrals before, and the process is still active. Each confirmed invitation adds 200 MRC to your wallet instantly. The students who refer consistently build the strongest balances. Your next share takes ten seconds.",
        bullets: [
            "200 MRC credited per confirmed friend",
            "Referrers with five or more invites earn at the highest rate",
            "Each referral is paid the moment the friend joins",
        ],
        primaryCta: "Resume referring",
        secondaryCta: "Not right now",
        footerNote: "Your last referral was 8 days ago. Your link is still active.",
        socialProof: "Weekly referrers earn three times more than occasional ones",
    },

    streak_break: {
        eyebrow: "Your referral activity has slowed",
        headline: "Consistency is what builds a balance.",
        sub: "You haven't referred anyone in over a week. The students who refer weekly are the ones earning consistently. Your link still works, and your classmates are still joining. Getting back into the routine takes one message.",
        bullets: [
            "Every week without a referral is 200 MRC you don't earn",
            "Weekly referrers build momentum faster than occasional ones",
            "Your wallet grows with each confirmed invite",
        ],
        primaryCta: "Restart my referrals",
        secondaryCta: "Dismiss",
        footerNote: "One message to your class group is all it takes.",
        socialProof: "Referrers who share weekly earn twice as much as last month",
    },

    top_earner: {
        eyebrow: "You're among the top referrers",
        headline: "You're earning faster than 95% of your peers.",
        sub: "Your referral performance is strong. But the top spot on your campus is still held by one invite. Closing that gap is a matter of one share. You've built this momentum, and the leaderboard resets monthly. Finish the month at your best.",
        bullets: [
            "Leaderboard ranks reset at the end of every month",
            "Each confirmed referral adds 200 MRC and moves you up",
            "Top three referrers receive a bonus badge on their profile",
        ],
        primaryCta: "View my earnings",
        secondaryCta: "I'm satisfied",
        footerNote: "You're one referral away from the top position.",
        socialProof: "Only 24 referrers share your tier, and you're ranked third",
    },

    classmate_nudge: {
        eyebrow: "A classmate just earned from a referral",
        headline: "Your classmates are using the program.",
        sub: "Someone in your cohort invited a friend today and earned 200 MRC. Your link is still active and your balance is still growing when you use it. The program has no expiration, but referrals happen in moments. Today is one of those moments.",
        bullets: [
            "Multiple students in your cohort joined through referrals this week",
            "One message to the right person earns you 200 MRC",
            "The program never expires, but momentum does",
        ],
        primaryCta: "Start earning today",
        secondaryCta: "Hide this",
        footerNote: "Your classmates are earning. Your link is ready when you are.",
        socialProof: "Over 87 referrals earned by your cohort this week",
    },
};