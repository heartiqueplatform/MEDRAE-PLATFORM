// src/components/progress/types.ts

export type UnitSubject = {
    id: string;
    name: string;
    imageUrl: string | null;
    progress: number;
    hoursStudied: number;
    topicsCompleted: number;
    totalTopics: number;
    rating: number;
};

export type OverallStats = {
    totalHours: number;
    totalStars: number;
    totalProgress: number;
    completedTopics: number;
    totalTopics: number;
};

export type SummaryData = {
    attempts: number;
    best: number;
    worst: number;
    average: number;
    latest: number;
};

export type SummaryOrEmpty = SummaryData | "empty" | null;