// src/components/simulation/panels/MediaGate.tsx
import { memo } from "react";
import { motion } from "framer-motion";
import {
    Lock,
    Mic,
    ShieldAlert,
    Unlock,
    Video,
    CheckCircle2,
    Camera,
    AudioLines,
    ArrowLeft,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

type Props = {
    cameraStream: MediaStream | null;
    audioStream: MediaStream | null;
    videoEl: HTMLVideoElement | null;
    setVideoEl: (el: HTMLVideoElement | null) => void;
    setCanvasEl: (el: HTMLCanvasElement | null) => void;
    onEnableCamera: () => void;
    onEnableMic: () => void;
    onInitiate: () => void;
    homeRoute: string;
};

export const MediaGate = memo(function MediaGate({
    cameraStream,
    audioStream,
    setVideoEl,
    setCanvasEl,
    onEnableCamera,
    onEnableMic,
    onInitiate,
    homeRoute,
}: Props) {
    const navigate = useNavigate();
    const ready = Boolean(cameraStream && audioStream);

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] overflow-y-auto bg-gray-50"
        >
            {/* Top bar */}
            <header className="sticky top-0 z-10 bg-white/80 backdrop-blur">
                <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
                    <motion.button
                        whileHover={{ x: -3 }}
                        onClick={() => navigate(homeRoute)}
                        className="flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Exit
                    </motion.button>

                    <div className="hidden items-center gap-2 rounded-sm bg-gray-100 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-widest text-gray-600 sm:flex">
                        <ShieldAlert className="h-3 w-3" />
                        Security Protocol Active
                    </div>
                </div>
            </header>

            <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
                <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_1.15fr] lg:gap-10">
                    {/* LEFT: Intro + checklist */}
                    <section className="flex flex-col justify-center space-y-6">
                        <div className="space-y-3">
                            <div className="inline-flex items-center gap-2 rounded-sm bg-gray-100 px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-gray-600">
                                <ShieldAlert className="h-3 w-3" />
                                Pre-session verification
                            </div>
                            <h1 className="text-4xl font-extrabold italic tracking-tight text-gray-900 sm:text-5xl">
                                Device{" "}
                                <span className="text-gray-500">Authorization</span>
                            </h1>
                            <p className="max-w-md text-sm leading-relaxed text-gray-500">
                                To ensure examination integrity, we require access
                                to your camera and microphone before the session
                                begins.
                            </p>
                        </div>

                        {/* Critical warning — borderless, amber fill */}
                        <div className="rounded-2xl bg-amber-50 p-4 shadow-sm">
                            <div className="flex items-start gap-3">
                                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                                <div className="space-y-1">
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                                        Critical notice
                                    </p>
                                    <p className="text-sm leading-relaxed text-amber-700">
                                        Pressing{" "}
                                        <kbd className="rounded bg-white px-1.5 py-0.5 text-[11px] font-bold text-amber-800 shadow-sm">
                                            ESC
                                        </kbd>{" "}
                                        during the simulation will trigger an
                                        immediate auto-submission.
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Checklist */}
                        <ul className="space-y-2.5">
                            <ChecklistItem
                                done={Boolean(cameraStream)}
                                label="Camera access granted"
                            />
                            <ChecklistItem
                                done={Boolean(audioStream)}
                                label="Microphone calibrated"
                            />
                            <ChecklistItem
                                done={ready}
                                label="Ready to initiate"
                            />
                        </ul>
                    </section>

                    {/* RIGHT: Device cards */}
                    <section className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                        {/* Camera card */}
                        <DeviceCard
                            icon={<Video className="h-5 w-5" />}
                            title="Visual Identity"
                            description="Facial detection verifies presence."
                            active={Boolean(cameraStream)}
                            activeLabel="Synced"
                            inactiveLabel="Enable"
                            onEnable={onEnableCamera}
                            accent="blue"
                        >
                            <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-gray-900">
                                {/* ALWAYS mounted, single instance — ref never churns */}
                                <video
                                    ref={setVideoEl}
                                    className="h-full w-full object-cover"
                                    style={{
                                        opacity: cameraStream ? 1 : 0,
                                    }}
                                    muted
                                    autoPlay
                                    playsInline
                                />
                                {!cameraStream && (
                                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-gray-500">
                                        <Camera className="h-7 w-7" />
                                        <span className="text-[10px] font-semibold uppercase tracking-widest">
                                            Camera preview
                                        </span>
                                    </div>
                                )}
                                {cameraStream && (
                                    <div className="absolute left-2 top-2 flex items-center gap-1.5 rounded-full bg-black/60 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-white backdrop-blur">
                                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-green-400" />
                                        Live
                                    </div>
                                )}
                            </div>
                        </DeviceCard>

                        {/* Mic card */}
                        <DeviceCard
                            icon={<Mic className="h-5 w-5" />}
                            title="Audio Environment"
                            description="Detects ambient noise and assistance."
                            active={Boolean(audioStream)}
                            activeLabel="Calibrated"
                            inactiveLabel="Enable"
                            onEnable={onEnableMic}
                            accent="violet"
                        >
                            <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-gray-900">
                                <canvas
                                    ref={setCanvasEl}
                                    className="h-full w-full"
                                />
                                {!audioStream && (
                                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-gray-500">
                                        <AudioLines className="h-7 w-7" />
                                        <span className="text-[10px] font-semibold uppercase tracking-widest">
                                            Audio monitor
                                        </span>
                                    </div>
                                )}
                            </div>
                        </DeviceCard>
                    </section>
                </div>

                {/* Bottom action bar */}
                <div className="mt-10 flex flex-col items-center gap-4 pt-8">
                    <motion.button
                        disabled={!ready}
                        onClick={onInitiate}
                        whileHover={ready ? { scale: 1.03 } : {}}
                        whileTap={ready ? { scale: 0.97 } : {}}
                        className={`inline-flex items-center gap-2 rounded-sm px-5 py-2.5 text-[11px] font-semibold tracking-[0.12em] transition-all duration-200 ${ready
                            ? "bg-gray-900 text-white shadow-md shadow-gray-900/15 hover:bg-black"
                            : "cursor-not-allowed bg-gray-100 text-gray-400"
                            }`}
                    >
                        {ready ? (
                            <Unlock className="h-3.5 w-3.5" />
                        ) : (
                            <Lock className="h-3.5 w-3.5" />
                        )}
                        {ready ? "Start Simulation" : "Waiting for Devices"}
                    </motion.button>

                    <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
                        <StatusPill
                            active={Boolean(cameraStream)}
                            label="Video Sync"
                        />
                        <StatusPill
                            active={Boolean(audioStream)}
                            label="Audio Calibration"
                        />
                    </div>
                </div>
            </main>
        </motion.div>
    );
});

/* ---------- Small presentational helpers ---------- */

function ChecklistItem({ done, label }: { done: boolean; label: string }) {
    return (
        <li className="flex items-center gap-3">
            <span
                className={`flex h-4 w-4 items-center justify-center rounded-full transition-colors ${done ? "bg-green-500 text-white" : "bg-gray-200 text-gray-400"
                    }`}
            >
                <CheckCircle2 className="h-3 w-3" />
            </span>
            <span
                className={`text-sm font-medium transition-colors ${done ? "text-gray-900" : "text-gray-400"
                    }`}
            >
                {label}
            </span>
        </li>
    );
}

function StatusPill({ active, label }: { active: boolean; label: string }) {
    return (
        <div className="flex items-center gap-2">
            <span
                className={`h-1.5 w-1.5 rounded-full transition-colors ${active ? "bg-green-500" : "bg-gray-300"
                    }`}
            />
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                {label}
            </span>
        </div>
    );
}

type DeviceCardProps = {
    icon: React.ReactNode;
    title: string;
    description: string;
    active: boolean;
    activeLabel: string;
    inactiveLabel: string;
    onEnable: () => void;
    accent: "blue" | "violet";
    children: React.ReactNode;
};

function DeviceCard({
    icon,
    title,
    description,
    active,
    activeLabel,
    inactiveLabel,
    onEnable,
    accent,
    children,
}: DeviceCardProps) {
    const accentClasses =
        accent === "blue"
            ? "bg-blue-50 text-blue-600"
            : "bg-violet-50 text-violet-600";

    return (
        <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="flex h-full flex-col rounded-3xl bg-white p-4 shadow-sm ring-1 ring-gray-900/5"
        >
            <div className="mb-3 flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                    <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${active ? "bg-green-50 text-green-600" : accentClasses
                            }`}
                    >
                        {active ? (
                            <CheckCircle2 className="h-5 w-5" />
                        ) : (
                            icon
                        )}
                    </div>
                    <div className="min-w-0">
                        <h3 className="truncate text-sm font-bold text-gray-900">
                            {title}
                        </h3>
                        <p className="truncate text-[11px] text-gray-500">
                            {description}
                        </p>
                    </div>
                </div>

                {/* Small, tiny action button — white ghost style matching page */}
                <motion.button
                    whileHover={active ? {} : { scale: 1.05 }}
                    whileTap={active ? {} : { scale: 0.95 }}
                    onClick={onEnable}
                    disabled={active}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider transition-all ${active
                        ? "cursor-default bg-green-100 text-green-700"
                        : "bg-white text-gray-700 shadow-sm ring-1 ring-gray-900/10 hover:bg-gray-50 hover:text-gray-900"
                        }`}
                >
                    {active ? activeLabel : inactiveLabel}
                </motion.button>
            </div>

            <div className="mt-1">{children}</div>
        </motion.div>
    );
}