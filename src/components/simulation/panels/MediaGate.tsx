// src/components/simulation/panels/MediaGate.tsx
import { memo } from "react";
import { motion } from "framer-motion";
import { Home, Lock, Mic, ShieldAlert, Unlock, Video } from "lucide-react";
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
    const ready = cameraStream && audioStream;

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-white z-[100] flex flex-col items-center justify-center p-4"
        >
            <div className="text-center space-y-4">
                <motion.button
                    whileHover={{ x: -5 }}
                    onClick={() => navigate(homeRoute)}
                    className="flex items-center gap-2 px-5 py-2.5 bg-white border-0 rounded-2xl text-gray-700 hover:bg-gray-50 transition-all font-semibold text-sm shadow-sm"
                >
                    <Home className="w-4 h-4" />
                    Exit to Dashboard
                </motion.button>
            </div>

            <div className="max-w-4xl w-full space-y-8">
                <div className="text-center space-y-4">
                    <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-gray-100 border-0 text-gray-700 text-[10px] uppercase tracking-widest">
                        <ShieldAlert className="w-3.5 h-3.5" /> Security Protocol Active
                    </div>
                    <h2 className="text-gray-900 text-4xl font-extrabold tracking-tight italic">
                        Device <span className="text-gray-800">Authorization</span>
                    </h2>
                    <div className="bg-white border-0 rounded-2xl p-4 max-w-2xl mx-auto shadow-sm">
                        <p className="text-gray-600 text-sm leading-relaxed">
                            To ensure examination integrity, we require access to your
                            camera and microphone.
                            <span className="text-gray-700 block mt-2 font-bold uppercase text-[11px] tracking-wider">
                                ⚠️ Critical: Pressing "ESC" during simulation will trigger
                                an immediate auto-submission.
                            </span>
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:max-w-full md:px-4 lg:px-6 mx-auto">
                    <motion.div className="relative bg-white rounded-3xl p-6 border-0 h-full flex flex-col items-center shadow-sm">
                        <div
                            className={`mb-4 p-4 rounded-2xl ${cameraStream
                                ? "bg-green-100 text-green-700"
                                : "bg-blue-100 text-blue-700"
                                }`}
                        >
                            <Video className="w-8 h-8" />
                        </div>
                        <h3 className="text-gray-900 font-bold mb-1">Visual Identity</h3>
                        <p className="text-gray-500 text-xs text-center mb-6 px-4">
                            Proctoring layer uses facial detection to verify candidate
                            presence.
                        </p>
                        <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={onEnableCamera}
                            className={`w-full py-3 rounded-xl font-bold text-xs uppercase tracking-widest transition-all border-0 ${cameraStream
                                ? "bg-green-600 text-white cursor-default"
                                : "bg-gray-100 text-gray-800 hover:bg-gray-200"
                                }`}
                        >
                            {cameraStream ? "Camera Synced" : "Enable Camera"}
                        </motion.button>
                    </motion.div>

                    <motion.div className="relative bg-white rounded-3xl p-6 border-0 h-full flex flex-col items-center shadow-sm">
                        <div className="relative w-full h-24 mb-4 rounded-xl overflow-hidden bg-gray-100 border-0">
                            <canvas ref={setCanvasEl} className="w-full h-full" />
                            {!audioStream && (
                                <div className="absolute inset-0 flex items-center justify-center">
                                    <Mic className="w-8 h-8 text-gray-400 animate-pulse" />
                                </div>
                            )}
                        </div>
                        <h3 className="text-gray-900 font-bold mb-1">Audio Environment</h3>
                        <p className="text-gray-500 text-xs text-center mb-6 px-4">
                            Detects excessive ambient noise and external assistance.
                        </p>
                        <motion.button
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={onEnableMic}
                            className={`w-full py-3 rounded-xl font-bold text-xs uppercase tracking-widest transition-all border-0 ${audioStream
                                ? "bg-green-600 text-white cursor-default"
                                : "bg-gray-100 text-gray-800 hover:bg-gray-200"
                                }`}
                        >
                            {audioStream ? "Mic Calibrated" : "Enable Microphone"}
                        </motion.button>
                    </motion.div>
                </div>

                <div className="flex flex-col items-center pt-6">
                    <motion.button
                        disabled={!ready}
                        onClick={onInitiate}
                        whileHover={ready ? { scale: 1.05 } : {}}
                        whileTap={{ scale: 0.95 }}
                        className={`relative group px-12 py-5 rounded-full text-sm uppercase tracking-[0.3em] transition-all border-0 ${ready
                            ? "bg-gray-900 text-white shadow-md hover:bg-black"
                            : "bg-gray-100 text-gray-400 cursor-not-allowed"
                            }`}
                    >
                        <div className="flex items-center gap-3">
                            {ready ? <Unlock className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
                            Initiate Simulation Session
                        </div>
                    </motion.button>

                    <div className="mt-6 flex items-center gap-4">
                        <div className="flex items-center gap-1.5">
                            <div
                                className={`w-2 h-2 rounded-full ${cameraStream ? "bg-green-500" : "bg-gray-300"
                                    }`}
                            />
                            <span className="text-[10px] font-bold text-gray-500 uppercase">
                                Video Sync
                            </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <div
                                className={`w-2 h-2 rounded-full ${audioStream ? "bg-green-500" : "bg-gray-300"
                                    }`}
                            />
                            <span className="text-[10px] font-bold text-gray-500 uppercase">
                                Audio Calibration
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Hidden video element — receives the stream via setVideoEl */}
            {cameraStream && (
                <video
                    ref={setVideoEl}
                    className="hidden"
                    muted
                    autoPlay
                    playsInline
                />
            )}
        </motion.div>
    );
});