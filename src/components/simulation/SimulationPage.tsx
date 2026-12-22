// src/components/simulation/SimulationPage.tsx
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { GlobalLoader } from "@/components/GlobalLoader";
import { LaptopRequiredGate } from "@/components/simulation/LaptopRequiredGate";
import { useAuth } from "@/context/AuthProvider";
import { useHomeRoute } from "@/hooks/useHomeRoute";
import { supabase } from "@/lib/supabaseClient";
import { haptic } from "@/lib/haptics";
import { playSound } from "@/lib/soundManager";
import { usePapers } from "./hooks/usePapers";
import { useQuestions } from "./hooks/useQuestions";
import { useExamTimer } from "./hooks/useExamTimer";
import { useWaveform } from "./hooks/useWaveform";
import {
    attachVideoStream,
    restartMedia,
    startMedia,
    stopAllMedia,
    type MediaHandle,
} from "./media";
import { generatePDF } from "./pdf/generatePDF";
import { DonePanel } from "./panels/DonePanel";
import { PaperListPanel } from "./panels/PaperListPanel";
import { QuestionView } from "./panels/QuestionView";
import { MediaGate } from "./panels/MediaGate";
import type { SimulationPaper } from "./types";
import { answersKey, timerKey } from "./constants";

const tap = () => {
    try {
        playSound("ui-tap");
    } catch {
        /* ignore */
    }
    try {
        haptic(12);
    } catch {
        /* ignore */
    }
};

function enterFullscreen() {
    const el = document.documentElement;
    if (el.requestFullscreen) el.requestFullscreen().catch(() => { });
}

function exitFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => { });
}

export default function SimulationPage() {
    const navigate = useNavigate();
    const home = useHomeRoute();
    const { user } = useAuth();
    const { papers, profile, isPremium, loading, statsMap, refreshStats, reload, markDone } = usePapers();
    const [selectedPaper, setSelectedPaper] = useState<SimulationPaper | null>(null);
    const [isLaptop, setIsLaptop] = useState(true);
    const [showMobileBlock, setShowMobileBlock] = useState(false);
    const [pendingPaperTitle, setPendingPaperTitle] = useState<string | undefined>(undefined);
    const [premiumOverlayPaper, setPremiumOverlayPaper] = useState<SimulationPaper | null>(null);
    const [resettingId, setResettingId] = useState<string | null>(null);
    const [showDonePanel, setShowDonePanel] = useState(false);
    const [pendingAction, setPendingAction] = useState<"submit" | "reset" | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const [currentIndex, setCurrentIndex] = useState(0);
    const [flags, setFlags] = useState<string[]>([]);
    const [skipped, setSkipped] = useState<string[]>([]);

    const [mediaAllowed, setMediaAllowed] = useState(false);
    const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
    const [audioStream, setAudioStream] = useState<MediaStream | null>(null);
    const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
    const [loudWarning, setLoudWarning] = useState(false);

    // Video element — callback ref tracked in state so attachVideoStream
    // re-runs when the element swaps between gate and question.
    const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null);

    // Canvas element — tracked in a ref (not state) so useWaveform can
    // read it every frame. Swaps between gate canvas and question canvas
    // are picked up automatically without re-binding the loop.
    const canvasElRef = useRef<HTMLCanvasElement | null>(null);
    const setCanvasEl = useCallback((el: HTMLCanvasElement | null) => {
        canvasElRef.current = el;
    }, []);
    const getCanvas = useCallback(() => canvasElRef.current, []);

    const mediaHandleRef = useRef<MediaHandle | null>(null);
    const confirmSubmitRef = useRef<() => void>(() => { });
    const aliveRef = useRef(true);
    const wasFullscreenRef = useRef(false);

    const { questions, answers, loading: qLoading, totalDuration, setAnswer, clearAnswers } =
        useQuestions(selectedPaper);

    const handleTimeUp = useCallback(() => {
        toast.error("Time's up — auto-submitting…");
        confirmSubmitRef.current();
    }, []);

    const timeLeft = useExamTimer(
        selectedPaper?.id ?? null,
        totalDuration,
        handleTimeUp
    );

    /* ─── Waveform reads the canvas every frame via getCanvas ─── */
    useWaveform(analyser, getCanvas, setLoudWarning);

    /* ─── Video binds to the currently-mounted video element ─── */
    useEffect(() => {
        attachVideoStream(videoEl, cameraStream);
    }, [videoEl, cameraStream]);

    /* ─── Alive guard ─────────────────────────────────── */
    useEffect(() => {
        aliveRef.current = true;
        return () => {
            aliveRef.current = false;
        };
    }, []);

    /* ─── Responsive gate ─────────────────────────────── */
    useEffect(() => {
        if (typeof window === "undefined") return;
        const check = () => setIsLaptop(window.innerWidth >= 1000);
        check();
        window.addEventListener("resize", check);
        return () => window.removeEventListener("resize", check);
    }, []);

    /* ─── Cleanup media when exam ends (selectedPaper → null) ─── */
    useEffect(() => {
        if (selectedPaper) return;
        stopAllMedia(mediaHandleRef.current);
        mediaHandleRef.current = null;
        setCameraStream(null);
        setAudioStream(null);
        setAnalyser(null);
        setMediaAllowed(false);
        setLoudWarning(false);
    }, [selectedPaper]);

    /* ─── Cleanup media on unmount ───────────────────── */
    useEffect(() => {
        return () => {
            stopAllMedia(mediaHandleRef.current);
            mediaHandleRef.current = null;
        };
    }, []);

    /* ─── pagehide ───────────────────────────────────── */
    useEffect(() => {
        const onPageHide = () => {
            stopAllMedia(mediaHandleRef.current);
            mediaHandleRef.current = null;
        };
        window.addEventListener("pagehide", onPageHide);
        return () => window.removeEventListener("pagehide", onPageHide);
    }, []);

    /* ─── Fullscreen EXIT → auto-submit ─────────────── */
    useEffect(() => {
        const onFsChange = () => {
            const inFs = !!document.fullscreenElement;
            if (inFs) {
                wasFullscreenRef.current = true;
                return;
            }
            if (wasFullscreenRef.current && selectedPaper && !isSubmitting) {
                wasFullscreenRef.current = false;
                confirmSubmitRef.current();
            }
        };
        document.addEventListener("fullscreenchange", onFsChange);
        return () => document.removeEventListener("fullscreenchange", onFsChange);
    }, [selectedPaper, isSubmitting]);

    /* ─── beforeunload ───────────────────────────────── */
    useEffect(() => {
        const h = (e: BeforeUnloadEvent) => {
            if (selectedPaper) {
                e.preventDefault();
                e.returnValue =
                    "Are you sure you want to leave? Your progress may be lost.";
            }
        };
        window.addEventListener("beforeunload", h);
        return () => window.removeEventListener("beforeunload", h);
    }, [selectedPaper]);

    /* ─── Electron lockdown ──────────────────────────── */
    useEffect(() => {
        if (!selectedPaper || !mediaAllowed) return;
        const isElectron = !!(window as any).electronAPI;
        if (!isElectron) return;
        (window as any).electronAPI.startExam();
        (window as any).electronAPI.onEscapePressed(() => {
            toast.error("ESC key is disabled during exam.");
        });
        (window as any).electronAPI.onBlockedClose(() => {
            toast.error("Cannot close during active exam.");
        });
        return () => {
            (window as any).electronAPI.endExam();
            (window as any).electronAPI.removeListeners();
        };
    }, [selectedPaper, mediaAllowed]);

    /* ─── Paper selection ────────────────────────────── */
    const handleBegin = useCallback(
        (paper: SimulationPaper) => {
            if (!isLaptop) {
                setPendingPaperTitle(paper.title);
                setShowMobileBlock(true);
                return;
            }
            tap();
            setSelectedPaper(paper);
            setCurrentIndex(0);
            setFlags([]);
            setSkipped([]);
            setShowDonePanel(false);
            setPendingAction(null);
            setMediaAllowed(false);
        },
        [isLaptop]
    );

    const handleReset = useCallback(
        async (paper: SimulationPaper) => {
            if (!user?.id) return;
            setResettingId(paper.id);
            try {
                await supabase
                    .from("simulation_results")
                    .delete()
                    .eq("paper_id", paper.id)
                    .eq("user_id", user.id);
                try {
                    localStorage.removeItem(answersKey(paper.id));
                    localStorage.removeItem(timerKey(paper.id));
                } catch {
                    /* ignore */
                }
                await reload({ force: true });
                toast.success("Submission reset");
            } catch (err: any) {
                toast.error(err?.message || "Reset failed");
            } finally {
                setResettingId(null);
            }
        },
        [user?.id, reload]
    );

    /* ─── Confirm submit ─────────────────────────────── */
    const confirmSubmit = useCallback(async () => {
        if (!selectedPaper || isSubmitting) return;
        if ((window as any).electronAPI) (window as any).electronAPI.endExam();
        setIsSubmitting(true);

        stopAllMedia(mediaHandleRef.current);
        mediaHandleRef.current = null;
        setCameraStream(null);
        setAudioStream(null);
        setAnalyser(null);
        setMediaAllowed(false);
        setLoudWarning(false);

        try {
            const correctCount = questions.reduce(
                (count, q) =>
                    answers[q.id] === q.correct_answer ? count + 1 : count,
                0
            );

            let freshProfile: any = profile;
            if (user?.id) {
                const { data, error } = await supabase
                    .from("profiles")
                    .select(
                        "name, email, institution, course, county, phone, subscription, role"
                    )
                    .eq("user_id", user.id)
                    .single();
                if (!error && data) freshProfile = data;

                await supabase.from("simulation_results").insert({
                    paper_id: selectedPaper.id,
                    user_id: user.id,
                    score: correctCount,
                    total_questions: questions.length,
                });
            }

            await generatePDF({
                profile: freshProfile,
                paper: selectedPaper,
                questions,
                answers,
            });

            try {
                localStorage.removeItem(answersKey(selectedPaper.id));
                localStorage.removeItem(timerKey(selectedPaper.id));
            } catch {
                /* ignore */
            }

            markDone(selectedPaper.id);
            setSelectedPaper(null);
            setShowDonePanel(false);
            setPendingAction(null);
            wasFullscreenRef.current = false;
            exitFullscreen();
            navigate(home, { replace: true });
        } catch (err: any) {
            toast.error(err?.message || "Submission failed");
        } finally {
            setIsSubmitting(false);
        }
    }, [
        selectedPaper,
        isSubmitting,
        questions,
        answers,
        user?.id,
        profile,
        navigate,
        home,
        markDone,
    ]);

    useEffect(() => {
        confirmSubmitRef.current = confirmSubmit;
    }, [confirmSubmit]);

    /* ─── Reset (from done panel) ────────────────────── */
    const resetNow = useCallback(() => {
        if (!selectedPaper) return;
        stopAllMedia(mediaHandleRef.current);
        mediaHandleRef.current = null;
        setCameraStream(null);
        setAudioStream(null);
        setAnalyser(null);
        setMediaAllowed(false);
        setLoudWarning(false);
        clearAnswers();
        setFlags([]);
        setSkipped([]);
        setCurrentIndex(0);
        setShowDonePanel(false);
        setPendingAction(null);
    }, [selectedPaper, clearAnswers]);

    /* ─── Media ──────────────────────────────────────── */
    const applyHandle = useCallback((handle: MediaHandle | null) => {
        if (!handle) {
            mediaHandleRef.current = null;
            setCameraStream(null);
            setAudioStream(null);
            setAnalyser(null);
            return;
        }
        mediaHandleRef.current = handle;
        setCameraStream(handle.videoStream);
        setAudioStream(handle.audioStream);
        setAnalyser(handle.analyser);
    }, []);

    const mediaOptions = useCallback(
        () => ({
            needCamera: true,
            needMic: true,
            isAlive: () => aliveRef.current,
            onStreams: (cam: MediaStream | null, mic: MediaStream | null) => {
                if (!aliveRef.current) return;
                setCameraStream(cam);
                if (mic) setAudioStream(mic);
            },
            onError: (err: unknown, kind: "camera" | "mic" | "audio") => {
                console.error(`Media error (${kind}):`, err);
                const name = (err as any)?.name;
                const msg =
                    name === "NotAllowedError" || name === "PermissionDeniedError"
                        ? `Please allow ${kind} access in your browser settings.`
                        : name === "NotReadableError"
                            ? `${kind} is busy — close other apps using it.`
                            : `Could not access ${kind}.`;
                toast.error(msg);
            },
        }),
        []
    );

    const initMedia = useCallback(async () => {
        applyHandle(null);
        try {
            const handle = await startMedia(mediaOptions());
            if (!aliveRef.current) {
                stopAllMedia(handle);
                return;
            }
            applyHandle(handle);
        } catch {
            /* onError already fired */
        }
    }, [applyHandle, mediaOptions]);

    const handleResetMedia = useCallback(async () => {
        const old = mediaHandleRef.current;
        applyHandle(null);
        try {
            const handle = await restartMedia(old, mediaOptions());
            if (!aliveRef.current) {
                stopAllMedia(handle);
                return;
            }
            applyHandle(handle);
        } catch {
            /* onError already fired */
        }
    }, [applyHandle, mediaOptions]);

    const handleEnableCamera = useCallback(async () => {
        await initMedia();
    }, [initMedia]);

    const handleEnableMic = useCallback(async () => {
        await initMedia();
    }, [initMedia]);

    /* ─── Initiate exam session ──────────────────────── */
    const handleInitiate = useCallback(() => {
        try {
            playSound("ui-tap");
        } catch {
            /* ignore */
        }
        enterFullscreen();
        setMediaAllowed(true);
    }, []);

    /* ─── Loading / gate / panels ────────────────────── */
    if (loading && papers.length === 0) {
        return (
            <div className="fixed inset-0 flex items-center justify-center z-50 bg-background text-foreground">
                <GlobalLoader />
            </div>
        );
    }

    if (showMobileBlock) {
        return (
            <LaptopRequiredGate
                paperTitle={selectedPaper?.title ?? pendingPaperTitle}
                onContinueLite={() => {
                    setShowMobileBlock(false);
                    setSelectedPaper(
                        papers.find((p) => p.title === pendingPaperTitle) || null
                    );
                }}
                backTo={home}
            />
        );
    }

    if (showDonePanel && selectedPaper && pendingAction) {
        return (
            <DonePanel
                questions={questions}
                answers={answers}
                flags={flags}
                skipped={skipped}
                pendingAction={pendingAction}
                isSubmitting={isSubmitting}
                onCancel={() => {
                    if (isSubmitting) return;
                    setShowDonePanel(false);
                    setPendingAction(null);
                }}
                onConfirm={() => {
                    if (pendingAction === "submit") confirmSubmit();
                    if (pendingAction === "reset") resetNow();
                }}
            />
        );
    }

    if (!selectedPaper) {
        return (
            <PaperListPanel
                papers={papers}
                isPremium={isPremium}
                isTutor={profile?.role === "tutor"}
                loading={loading}
                premiumOverlayPaper={premiumOverlayPaper}
                onCloseOverlay={() => setPremiumOverlayPaper(null)}
                onOpenOverlay={setPremiumOverlayPaper}
                onBegin={handleBegin}
                onReset={handleReset}
                onBack={() => navigate(home, { replace: true })}
                onUpgrade={() => {
                    setPremiumOverlayPaper(null);
                    navigate("/subscription", {
                        state: {
                            role: profile?.role === "tutor" ? "tutor" : "student",
                        },
                    });
                }}
                resettingId={resettingId}
                paperTitleCount={papers.length}
                statsMap={statsMap}
                currentUserId={user?.id ?? null}
                onRefreshStats={refreshStats}
            />
        );
    }

    if (qLoading) {
        return (
            <div className="fixed inset-0 flex items-center justify-center z-50 bg-background text-foreground">
                <GlobalLoader />
            </div>
        );
    }

    if (questions.length === 0) {
        return (
            <div className="fixed inset-0 w-screen h-screen bg-gradient-to-b from-slate-50 to-white dark:from-gray-900 dark:to-gray-950 flex flex-col items-center justify-center p-8 z-50">
                <div className="max-w-md w-full text-center space-y-6">
                    <div className="mx-auto w-20 h-20 rounded-full bg-amber-50 dark:bg-amber-900/20 flex items-center justify-center">
                        <span className="text-4xl">📄</span>
                    </div>
                    <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-200">
                        No Questions Available
                    </h2>
                    <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed">
                        This assessment paper is currently being prepared by our content
                        team. Questions are typically added within 24-48 hours after
                        paper creation.
                    </p>
                    <button
                        className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-4 rounded-xl"
                        onClick={() => {
                            setSelectedPaper(null);
                        }}
                    >
                        ← Browse Available Papers
                    </button>
                </div>
            </div>
        );
    }

    return (
        <>
            <QuestionView
                questions={questions}
                currentIndex={currentIndex}
                answers={answers}
                flags={flags}
                skipped={skipped}
                timeLeft={timeLeft}
                loudWarning={loudWarning}
                mediaAllowed={mediaAllowed}
                cameraStream={cameraStream}
                videoEl={videoEl}
                setVideoEl={setVideoEl}
                setCanvasEl={setCanvasEl}
                onSelect={(opt) => {
                    const q = questions[currentIndex];
                    if (q) setAnswer(q.id, opt);
                }}
                onFlag={() => {
                    const q = questions[currentIndex];
                    if (q && !flags.includes(q.id)) setFlags([...flags, q.id]);
                }}
                onSkip={() => {
                    const q = questions[currentIndex];
                    if (q && !skipped.includes(q.id)) setSkipped([...skipped, q.id]);
                    if (currentIndex < questions.length - 1) {
                        setCurrentIndex(currentIndex + 1);
                    }
                }}
                onPrev={() => {
                    if (currentIndex > 0) setCurrentIndex(currentIndex - 1);
                }}
                onNext={() => {
                    if (currentIndex < questions.length - 1) {
                        setCurrentIndex(currentIndex + 1);
                    }
                }}
                onJump={setCurrentIndex}
                onSubmit={() => {
                    setPendingAction("submit");
                    setShowDonePanel(true);
                }}
                onReset={() => {
                    setPendingAction("reset");
                    setShowDonePanel(true);
                }}
                onResetMedia={handleResetMedia}
            />

            {!mediaAllowed && (
                <MediaGate
                    cameraStream={cameraStream}
                    audioStream={audioStream}
                    videoEl={videoEl}
                    setVideoEl={setVideoEl}
                    setCanvasEl={setCanvasEl}
                    onEnableCamera={handleEnableCamera}
                    onEnableMic={handleEnableMic}
                    onInitiate={handleInitiate}
                    homeRoute={home}
                />
            )}
        </>
    );
}