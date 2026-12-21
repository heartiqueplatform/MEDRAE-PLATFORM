// src/components/student/simulationStorage.ts
export const SIMULATION_CACHE_KEY = "simulation_papers_v3";
export const SIMULATION_CACHE_TTL_MS = 15 * 60 * 1000;

export interface SimulationPaper {
    id: string;
    title: string;
    description: string | null;
    course: string | null;
    block: string | null;
    is_free: boolean;
    created_at: string;
    duration: number | null;
    image_url: string | null;
    attempt_count?: number;
    total_questions?: number;
}

interface CachedEnvelope {
    data: SimulationPaper[];
    timestamp: number;
}

export function readSimulationCache(): { data: SimulationPaper[]; ts: number } | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(SIMULATION_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as CachedEnvelope;
        if (!Array.isArray(parsed?.data)) return null;
        return { data: parsed.data, ts: parsed.timestamp ?? 0 };
    } catch {
        return null;
    }
}

export function writeSimulationCache(data: SimulationPaper[]): void {
    if (typeof window === "undefined") return;
    if (!Array.isArray(data) || data.length === 0) return;
    try {
        localStorage.setItem(
            SIMULATION_CACHE_KEY,
            JSON.stringify({ data, timestamp: Date.now() })
        );
    } catch { /* quota — ignore */ }
}

export function isSimulationCacheFresh(ts: number): boolean {
    return Date.now() - ts < SIMULATION_CACHE_TTL_MS;
}