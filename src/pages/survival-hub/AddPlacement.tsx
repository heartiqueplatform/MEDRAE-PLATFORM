import React, { useEffect, useState, useRef, useCallback, memo } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { cachedSurvivalService } from "../../lib/services/survivalService";
import {
    getCachedPremium,
    resolveSubscription,
    subscribeToSubscription,
    type SubscriptionSnapshot,
} from "@/lib/subscription";
import { useAuth } from "@/context/AuthProvider";
import { uploadImageGetUrl } from "@/lib/cloudinary";
import {
    ChevronLeft,
    Save,
    Hospital,
    Stethoscope,
    Phone,
    Loader2,
    Camera,
    X,
    Lock,
    Sparkles,
    Image as ImageIcon,
} from "lucide-react";
import { toast } from "sonner";
import { playSound } from "@/lib/soundManager";
import { haptic } from "@/lib/haptics";

const UPLOAD_TIMEOUT_MS = 30_000;
const UPLOAD_FOLDER = "medrae/placements";
const MAX_PHOTOS = 3;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const FORM_ID = "add-placement-form";

function tap(type: "light" | "success" | "warning" = "light") {
    try {
        playSound("ui-tap");
    } catch {
        /* ignore */
    }
    if (type === "success") haptic([15, 30, 15]);
    else if (type === "warning") haptic(40);
    else haptic(12);
}

async function uploadWithTimeout(file: File, folder: string): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), UPLOAD_TIMEOUT_MS);
    try {
        return await uploadImageGetUrl(file, folder, controller.signal);
    } finally {
        clearTimeout(timer);
    }
}

const sectionVariant = {
    hidden: { opacity: 0, y: 6 },
    show: {
        opacity: 1,
        y: 0,
        transition: { duration: 0.18, ease: [0.32, 0.72, 0, 1] },
    },
} as const;

const AddPlacementPage = () => {
    const navigate = useNavigate();
    const { user, loading: authLoading, initialized } = useAuth();

    const [submitting, setSubmitting] = useState(false);
    const [uploadingImage, setUploadingImage] = useState(false);

    const [isPremium, setIsPremium] = useState<boolean>(() =>
        getCachedPremium(user?.id ?? null) === true,
    );
    const [checkingSub, setCheckingSub] = useState(true);
    const [showLockOverlay, setShowLockOverlay] = useState(false);

    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
    const [previews, setPreviews] = useState<string[]>([]);

    const [formData, setFormData] = useState({
        hospital_name: "",
        location: "",
        county: "",
        ward_specialties: "",
        student_friendly: true,
        supervisor_contact: "",
        intake_notes: "",
    });

    const mountedRef = useRef(true);
    const previewsRef = useRef<string[]>([]);
    previewsRef.current = previews;

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            for (const url of previewsRef.current) {
                try {
                    URL.revokeObjectURL(url);
                } catch {
                    /* ignore */
                }
            }
        };
    }, []);

    useEffect(() => {
        if (authLoading || !initialized) return;

        if (!user) {
            setIsPremium(false);
            setCheckingSub(false);
            return;
        }

        const cached = getCachedPremium(user.id);
        if (cached === true) setIsPremium(true);
        else if (cached === false) setIsPremium(false);

        let cancelled = false;

        resolveSubscription(user.id)
            .then((snap: SubscriptionSnapshot) => {
                if (cancelled || !mountedRef.current) return;
                setIsPremium(!!snap.isPremium);
            })
            .catch(() => {
                /* keep cached value */
            })
            .finally(() => {
                if (!cancelled && mountedRef.current) setCheckingSub(false);
            });

        const unsub = subscribeToSubscription((snap) => {
            if (!mountedRef.current) return;
            if (snap.userId && user?.id && snap.userId !== user.id) return;
            setIsPremium(!!snap.isPremium);
        });

        return () => {
            cancelled = true;
            unsub();
        };
    }, [user?.id, authLoading, initialized]);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!e.target.files) return;
        const files = Array.from(e.target.files);

        const invalidFiles = files.filter((f) => !f.type.startsWith("image/"));
        if (invalidFiles.length > 0) {
            toast.error("Please upload only image files");
            e.target.value = "";
            return;
        }

        const oversized = files.filter((f) => f.size > MAX_FILE_BYTES);
        if (oversized.length > 0) {
            toast.error("Images must be less than 5MB each");
            e.target.value = "";
            return;
        }

        if (files.length + selectedFiles.length > MAX_PHOTOS) {
            toast.error(`Maximum ${MAX_PHOTOS} photos allowed`);
            e.target.value = "";
            return;
        }

        tap();
        setSelectedFiles((prev) => [...prev, ...files]);
        setPreviews((prev) => [
            ...prev,
            ...files.map((f) => URL.createObjectURL(f)),
        ]);
        toast.success(`${files.length} image(s) selected`);
        e.target.value = "";
    };

    const removePhoto = useCallback((index: number) => {
        tap();
        setPreviews((prev) => {
            const url = prev[index];
            if (url) {
                try {
                    URL.revokeObjectURL(url);
                } catch {
                    /* ignore */
                }
            }
            return prev.filter((_, i) => i !== index);
        });
        setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (submitting || uploadingImage) return;

        if (!user) {
            toast.error("Please log in first");
            return;
        }

        if (!isPremium) {
            tap("warning");
            setShowLockOverlay(true);
            return;
        }

        if (!formData.hospital_name.trim()) {
            toast.error("Hospital name is required");
            return;
        }
        if (!formData.county.trim() || !formData.location.trim()) {
            toast.error("County and location are required");
            return;
        }
        if (!formData.ward_specialties.trim()) {
            toast.error("Ward specialties are required");
            return;
        }

        tap("success");
        setSubmitting(true);

        try {
            let imageUrls: string[] = [];

            if (selectedFiles.length > 0) {
                setUploadingImage(true);
                toast.info(`Uploading ${selectedFiles.length} image(s)…`);
                try {
                    for (const file of selectedFiles) {
                        const url = await uploadWithTimeout(file, UPLOAD_FOLDER);
                        imageUrls.push(url);
                    }
                } catch (error) {
                    console.error("Upload error:", error);
                    toast.error(
                        "Failed to upload images. Placement will be created without images.",
                    );
                    imageUrls = [];
                } finally {
                    setUploadingImage(false);
                }
            }

            await cachedSurvivalService.createPlacementSite({
                ...formData,
                images: imageUrls,
            });

            toast.success("Hospital added to placement directory");
            navigate("/survival-hub/placements");
        } catch (error: any) {
            console.error("Error creating placement:", error);
            toast.error(error?.message || "Failed to create placement site");
        } finally {
            setSubmitting(false);
        }
    };

    const handleBack = useCallback(() => {
        tap();
        navigate("/survival-hub/placements", { replace: true });
    }, [navigate]);

    return (
        <div className="h-[100dvh] w-full flex flex-col bg-slate-50 dark:bg-[#0d1117]">
            {/* ── Header ──────────────────────────────────────── */}
            <header className="shrink-0 flex items-center gap-2 px-2 h-14
                               bg-white dark:bg-[#0d1117]
                               border-0
                               z-30 safe-top">
                <button
                    onClick={handleBack}
                    aria-label="Go back"
                    className="h-10 w-10 rounded-full flex items-center justify-center
                               text-slate-700 dark:text-slate-200
                               active:bg-slate-100 dark:active:bg-white/5
                               transition-colors"
                    style={{ touchAction: "manipulation" }}
                >
                    <ChevronLeft className="h-5 w-5" strokeWidth={2.5} />
                </button>
                <div className="flex-1 min-w-0">
                    <h1 className="text-base font-bold leading-tight truncate
                                   text-slate-900 dark:text-white">
                        Add placement site
                    </h1>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate">
                        Contribute to the NCK directory
                    </p>
                </div>
                {isPremium && (
                    <span className="shrink-0 inline-flex items-center gap-1
                                     bg-amber-50 dark:bg-amber-400/10
                                     text-amber-700 dark:text-amber-400
                                     text-[10px] font-bold uppercase tracking-wider
                                     px-2 py-1 rounded-full">
                        <Sparkles className="h-2.5 w-2.5" />
                        Pro
                    </span>
                )}
            </header>

            {/* ── Body ────────────────────────────────────────── */}
            <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
                <motion.form
                    id={FORM_ID}
                    onSubmit={handleSubmit}
                    initial="hidden"
                    animate="show"
                    variants={{
                        hidden: {},
                        show: { transition: { staggerChildren: 0.04 } },
                    }}
                    className="w-full max-w-2xl mx-auto px-4 py-4 space-y-3 safe-bottom"
                    style={{ paddingBottom: "calc(6rem + env(safe-area-inset-bottom, 0px))" }}
                >
                    {/* Hospital info */}
                    <motion.section
                        variants={sectionVariant}
                        className="rounded-2xl bg-white dark:bg-[#161b22] p-3 space-y-3
                                   shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none"
                    >
                        <SectionHeader
                            icon={Hospital}
                            label="Step 1 · Hospital info"
                            tone="amber"
                        />

                        <Field label="Hospital name" required>
                            <input
                                required
                                placeholder="e.g. Kenyatta National Hospital"
                                value={formData.hospital_name}
                                onChange={(e) =>
                                    setFormData((prev) => ({
                                        ...prev,
                                        hospital_name: e.target.value,
                                    }))
                                }
                                className="w-full h-11 rounded-xl border-0 outline-none
                                           bg-slate-50 dark:bg-[#0d1117]
                                           px-3.5 text-sm
                                           text-slate-900 dark:text-white
                                           placeholder:text-slate-400 dark:placeholder:text-slate-500
                                           focus:ring-2 focus:ring-amber-500/40
                                           transition-shadow"
                                style={{ touchAction: "manipulation" }}
                            />
                        </Field>

                        <div className="grid grid-cols-2 gap-2">
                            <Field label="County" required>
                                <input
                                    required
                                    placeholder="e.g. Nairobi"
                                    value={formData.county}
                                    onChange={(e) =>
                                        setFormData((prev) => ({
                                            ...prev,
                                            county: e.target.value,
                                        }))
                                    }
                                    className="w-full h-11 rounded-xl border-0 outline-none
                                               bg-slate-50 dark:bg-[#0d1117]
                                               px-3.5 text-sm
                                               text-slate-900 dark:text-white
                                               placeholder:text-slate-400 dark:placeholder:text-slate-500
                                               focus:ring-2 focus:ring-amber-500/40
                                               transition-shadow"
                                    style={{ touchAction: "manipulation" }}
                                />
                            </Field>

                            <Field label="Town / location" required>
                                <input
                                    required
                                    placeholder="e.g. Upper Hill"
                                    value={formData.location}
                                    onChange={(e) =>
                                        setFormData((prev) => ({
                                            ...prev,
                                            location: e.target.value,
                                        }))
                                    }
                                    className="w-full h-11 rounded-xl border-0 outline-none
                                               bg-slate-50 dark:bg-[#0d1117]
                                               px-3.5 text-sm
                                               text-slate-900 dark:text-white
                                               placeholder:text-slate-400 dark:placeholder:text-slate-500
                                               focus:ring-2 focus:ring-amber-500/40
                                               transition-shadow"
                                    style={{ touchAction: "manipulation" }}
                                />
                            </Field>
                        </div>
                    </motion.section>

                    {/* Photos */}
                    <motion.section
                        variants={sectionVariant}
                        className="rounded-2xl bg-white dark:bg-[#161b22] p-3 space-y-3
                                   shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none"
                    >
                        <SectionHeader
                            icon={Camera}
                            label={`Step 2 · Site photos (${selectedFiles.length}/${MAX_PHOTOS})`}
                            tone="blue"
                        />

                        <div className="grid grid-cols-3 gap-1.5">
                            {previews.map((src, index) => (
                                <div
                                    key={index}
                                    className="relative aspect-square rounded-xl overflow-hidden
                                               bg-slate-100 dark:bg-white/[0.06]"
                                >
                                    <img
                                        src={src}
                                        className="h-full w-full object-cover"
                                        alt={`Preview ${index + 1}`}
                                        decoding="async"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => removePhoto(index)}
                                        aria-label="Remove photo"
                                        className="absolute top-1 right-1
                                                   h-6 w-6 rounded-full
                                                   bg-black/60 text-white
                                                   flex items-center justify-center
                                                   active:scale-[0.92] transition-transform"
                                        style={{ touchAction: "manipulation" }}
                                    >
                                        <X className="h-3 w-3" strokeWidth={2.75} />
                                    </button>
                                </div>
                            ))}

                            {selectedFiles.length < MAX_PHOTOS && (
                                <label
                                    className="flex flex-col items-center justify-center aspect-square
                                               rounded-xl
                                               bg-slate-50 dark:bg-[#0d1117]
                                               border border-dashed
                                               border-slate-200 dark:border-white/[0.1]
                                               active:scale-[0.97] transition-transform
                                               cursor-pointer"
                                    style={{ touchAction: "manipulation" }}
                                >
                                    <ImageIcon className="h-5 w-5 text-slate-400 dark:text-slate-500" />
                                    <span className="text-[9px] font-bold uppercase tracking-wider
                                                     text-slate-500 dark:text-slate-400 mt-1">
                                        Add
                                    </span>
                                    <input
                                        type="file"
                                        accept="image/*"
                                        multiple
                                        className="hidden"
                                        onChange={handleFileChange}
                                    />
                                </label>
                            )}
                        </div>

                        <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug text-center">
                            Up to {MAX_PHOTOS} photos · PNG, JPG, WEBP · Max 5MB each
                            {uploadingImage && (
                                <span className="flex items-center justify-center gap-1 mt-1
                                                 text-amber-600 dark:text-amber-400 font-bold">
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    Uploading…
                                </span>
                            )}
                        </p>
                    </motion.section>

                    {/* Ward details */}
                    <motion.section
                        variants={sectionVariant}
                        className="rounded-2xl bg-white dark:bg-[#161b22] p-3 space-y-3
                                   shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none"
                    >
                        <SectionHeader
                            icon={Stethoscope}
                            label="Step 3 · Ward details"
                            tone="emerald"
                        />

                        <Field label="Ward specialties" required>
                            <input
                                required
                                placeholder="e.g. Med/Surg, Paeds, ICU"
                                value={formData.ward_specialties}
                                onChange={(e) =>
                                    setFormData((prev) => ({
                                        ...prev,
                                        ward_specialties: e.target.value,
                                    }))
                                }
                                className="w-full h-11 rounded-xl border-0 outline-none
                                           bg-slate-50 dark:bg-[#0d1117]
                                           px-3.5 text-sm
                                           text-slate-900 dark:text-white
                                           placeholder:text-slate-400 dark:placeholder:text-slate-500
                                           focus:ring-2 focus:ring-amber-500/40
                                           transition-shadow"
                                style={{ touchAction: "manipulation" }}
                            />
                        </Field>

                        <Field label="Intake notes">
                            <textarea
                                placeholder="e.g. Bring own scrubs and logbook"
                                rows={3}
                                value={formData.intake_notes}
                                onChange={(e) =>
                                    setFormData((prev) => ({
                                        ...prev,
                                        intake_notes: e.target.value,
                                    }))
                                }
                                className="w-full rounded-xl border-0 outline-none resize-none
                                           bg-slate-50 dark:bg-[#0d1117]
                                           px-3.5 py-2.5 text-sm
                                           text-slate-900 dark:text-white
                                           placeholder:text-slate-400 dark:placeholder:text-slate-500
                                           focus:ring-2 focus:ring-amber-500/40
                                           transition-shadow"
                                style={{ touchAction: "manipulation" }}
                            />
                        </Field>
                    </motion.section>

                    {/* Contact */}
                    <motion.section
                        variants={sectionVariant}
                        className="rounded-2xl bg-white dark:bg-[#161b22] p-3 space-y-3
                                   shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none"
                    >
                        <SectionHeader
                            icon={Phone}
                            label="Step 4 · Contact info"
                            tone="rose"
                        />

                        <Field label="Supervisor contact">
                            <input
                                type="text"
                                placeholder="WhatsApp number or email"
                                value={formData.supervisor_contact}
                                onChange={(e) =>
                                    setFormData((prev) => ({
                                        ...prev,
                                        supervisor_contact: e.target.value,
                                    }))
                                }
                                className="w-full h-11 rounded-xl border-0 outline-none
                                           bg-slate-50 dark:bg-[#0d1117]
                                           px-3.5 text-sm
                                           text-slate-900 dark:text-white
                                           placeholder:text-slate-400 dark:placeholder:text-slate-500
                                           focus:ring-2 focus:ring-amber-500/40
                                           transition-shadow"
                                style={{ touchAction: "manipulation" }}
                            />
                        </Field>
                    </motion.section>

                    {/* ── Inline Pro notice + Save button (scroll-end) ───── */}
                    <motion.section
                        variants={sectionVariant}
                        className="pt-1 space-y-2"
                    >
                        {showLockOverlay && (
                            <div className="rounded-xl bg-amber-50 dark:bg-amber-400/10 p-3 space-y-2">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-1.5">
                                        <Sparkles className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                                        <span className="text-[10px] font-bold uppercase tracking-wider
                                                         text-amber-700 dark:text-amber-400">
                                            Contributor verification
                                        </span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            tap();
                                            setShowLockOverlay(false);
                                        }}
                                        aria-label="Close"
                                        className="h-6 w-6 rounded-full
                                                   text-amber-700 dark:text-amber-400
                                                   flex items-center justify-center
                                                   active:bg-amber-100 dark:active:bg-amber-400/20"
                                        style={{ touchAction: "manipulation" }}
                                    >
                                        <X className="h-3 w-3" strokeWidth={2.5} />
                                    </button>
                                </div>
                                <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-snug">
                                    Placement data is vital for students. Only{" "}
                                    <strong>Medrae Pro</strong> members can contribute
                                    to this directory — this keeps every site verified
                                    and trustworthy.
                                </p>
                                <button
                                    type="button"
                                    onClick={() => {
                                        tap("success");
                                        navigate("/subscription");
                                    }}
                                    className="w-full h-9 rounded-lg
                                               bg-amber-500 text-white
                                               text-[11px] font-bold
                                               active:scale-[0.97] transition-transform"
                                    style={{ touchAction: "manipulation" }}
                                >
                                    Upgrade to unlock
                                </button>
                            </div>
                        )}

                        <button
                            disabled={submitting || uploadingImage || checkingSub}
                            type={isPremium ? "submit" : "button"}
                            form={isPremium ? FORM_ID : undefined}
                            onClick={() => {
                                if (!isPremium) {
                                    tap("warning");
                                    setShowLockOverlay(true);
                                }
                            }}
                            className="w-full h-11 rounded-xl
                                       bg-amber-500 text-white
                                       text-sm font-bold
                                       flex items-center justify-center gap-2
                                       active:scale-[0.97] transition-transform
                                       disabled:opacity-60 disabled:cursor-not-allowed
                                       disabled:active:scale-100"
                            style={{ touchAction: "manipulation" }}
                        >
                            {submitting || uploadingImage ? (
                                <>
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    {uploadingImage ? "Uploading images…" : "Saving site…"}
                                </>
                            ) : (
                                <>
                                    {isPremium ? (
                                        <Save className="h-4 w-4" />
                                    ) : (
                                        <Lock className="h-4 w-4" />
                                    )}
                                    Save placement site
                                </>
                            )}
                        </button>

                        {!isPremium && !checkingSub && (
                            <p className="text-[10px] text-center text-slate-500 dark:text-slate-400 leading-snug px-2">
                                Contributing is a Pro feature to keep the directory
                                verified and trusted. You can still browse placements
                                freely.
                            </p>
                        )}
                    </motion.section>
                </motion.form>
            </main>
        </div>
    );
};

/* ------------------------------------------------------------------ */
/*  Subcomponents                                                     */
/* ------------------------------------------------------------------ */

const SectionHeader = memo(function SectionHeader({
    icon: Icon,
    label,
    tone,
}: {
    icon: React.ComponentType<{ className?: string }>;
    label: string;
    tone: "amber" | "blue" | "emerald" | "rose";
}) {
    const toneMap = {
        amber:
            "bg-amber-50 dark:bg-amber-400/10 text-amber-600 dark:text-amber-400",
        blue: "bg-blue-50 dark:bg-blue-400/10 text-blue-600 dark:text-blue-400",
        emerald:
            "bg-emerald-50 dark:bg-emerald-400/10 text-emerald-600 dark:text-emerald-400",
        rose: "bg-rose-50 dark:bg-rose-400/10 text-rose-600 dark:text-rose-400",
    }[tone];

    const textTone = {
        amber: "text-amber-700 dark:text-amber-400",
        blue: "text-blue-700 dark:text-blue-400",
        emerald: "text-emerald-700 dark:text-emerald-400",
        rose: "text-rose-700 dark:text-rose-400",
    }[tone];

    return (
        <div className="flex items-center gap-2">
            <div
                className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${toneMap}`}
            >
                <Icon className="h-4 w-4" />
            </div>
            <p className={`text-[10px] font-bold uppercase tracking-wider ${textTone}`}>
                {label}
            </p>
        </div>
    );
});

const Field = memo(function Field({
    label,
    required,
    children,
}: {
    label: string;
    required?: boolean;
    children: React.ReactNode;
}) {
    return (
        <div className="space-y-1.5">
            <label className="flex items-center gap-1
                              text-[10px] font-bold uppercase tracking-wider
                              text-slate-500 dark:text-slate-400">
                {label}
                {required && (
                    <span className="text-rose-500 dark:text-rose-400 normal-case tracking-normal">
                        *
                    </span>
                )}
            </label>
            {children}
        </div>
    );
});

export default AddPlacementPage;