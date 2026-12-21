import type { WelcomeWindow } from "../types";

export type MedraeLine = { score: number; text: string; tone: "high" | "mid" | "low" };

export function pickMedraeLine(score: number, firstName: string): MedraeLine {
    if (score >= 80) return { score, tone: "high", text: `Medrae here, ${firstName}. Your exam readiness is at ${Math.round(score)} percent. You are in strong shape. Keep sharp with a timed Proctored full paper this week.` };
    if (score >= 70) return { score, tone: "high", text: `Medrae here, ${firstName}. Your exam readiness is at ${Math.round(score)} percent. You are nearly there. One more Proctored full paper should seal it.` };
    if (score >= 50) return { score, tone: "mid", text: `Medrae here, ${firstName}. Your exam readiness is at ${Math.round(score)} percent. You are on track. Focus on your weakest units and try a Proctored full paper this week.` };
    if (score >= 30) return { score, tone: "low", text: `Medrae here, ${firstName}. Your exam readiness is at ${Math.round(score)} percent. That is not yet where we want it. Do more questions from Prep Quizzes and sit one Proctored Readiness full paper.` };
    return { score, tone: "low", text: `Medrae here, ${firstName}. Your exam readiness is at ${Math.round(score)} percent. Let us change that. Start with Prep Quizzes today, then attempt a Proctored Readiness full paper.` };
}

export function getTimeGreeting(hour: number): string {
    if (hour >= 5 && hour < 12) return "Good morning";
    if (hour >= 12 && hour < 17) return "Good afternoon";
    if (hour >= 17 && hour < 21) return "Good evening";
    return "Good night";
}

// Option A: morning 4–12, evening 12–19, night 19–4
export function getWelcomeWindow(hour: number): WelcomeWindow {
    if (hour >= 4 && hour < 12) return "morning";
    if (hour >= 12 && hour < 19) return "evening";
    return "night";
}