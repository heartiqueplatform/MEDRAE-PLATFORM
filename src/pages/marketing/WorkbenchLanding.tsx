// src/pages/marketing/WorkbenchLanding.tsx
import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { motion, useReducedMotion } from "framer-motion";
import {
    CalendarDays,
    Clock,
    FileText,
    ShieldCheck,
    WifiOff,
    Bell,
    ChevronDown,
    Check,
    ArrowRight,
    ArrowLeft,
    Smartphone,
    Lock,
    FolderLock,
    Stethoscope,
    GraduationCap,
} from "lucide-react";
import SiteFooter from "@/components/index/SiteFooter";

/* ─────────────────────────────────────────────────────────────
   Structured data
   ───────────────────────────────────────────────────────────── */
const JSON_LD = [
    {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "Medrae Workbench",
        applicationCategory: "ProductivityApplication",
        operatingSystem: "Web, Android",
        description:
            "A personal operating system for Kenyan nurses and nursing students. Tasks, shifts, clinical logbook, portfolio exports. Free, offline-first, private by design.",
        url: "https://medrae-nursing.vercel.app/for/workbench",
        offers: {
            "@type": "Offer",
            price: "0",
            priceCurrency: "KES",
            description: "Free forever. Cloud backup is an optional paid add-on.",
        },
        featureList: [
            "Tasks and calendar",
            "Shift tracker with full-screen alarms",
            "Clinical placement manager",
            "De-identified clinical logbook",
            "Document organiser with expiry reminders",
            "Finance tracker in KES",
            "Professional PDF portfolio export",
            "Offline-first, works with no internet",
        ],
        author: {
            "@type": "Organization",
            name: "Medrae Nursing",
            url: "https://medrae-nursing.vercel.app",
        },
    },
    {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: [
            {
                "@type": "Question",
                name: "Is Medrae Workbench free?",
                acceptedAnswer: {
                    "@type": "Answer",
                    text: "Yes. Every feature works without paying. Tasks, shifts, alarms, clinical logbook, document organiser, finance tracker, and PDF exports. The only paid feature is optional cloud backup and cross-device sync.",
                },
            },
            {
                "@type": "Question",
                name: "Does Workbench work offline?",
                acceptedAnswer: {
                    "@type": "Answer",
                    text: "Yes. Workbench is offline-first. Your phone is the primary workspace. You can log shifts, complete tasks, write notes, and export a portfolio with no internet connection.",
                },
            },
            {
                "@type": "Question",
                name: "Will my data be backed up?",
                acceptedAnswer: {
                    "@type": "Answer",
                    text: "Your data lives on your device by default. If you want a backup and cross-device sync, premium cloud backup is available as an optional add-on. You are never required to enable it.",
                },
            },
            {
                "@type": "Question",
                name: "Is Workbench safe for clinical data?",
                acceptedAnswer: {
                    "@type": "Answer",
                    text: "The clinical logbook is de-identified by design. You record procedures, reflections, and learning outcomes, never patient names or identifiers. Documents stay on your device. Workbench is not an electronic patient record and should not be used as one.",
                },
            },
            {
                "@type": "Question",
                name: "Can I export my records?",
                acceptedAnswer: {
                    "@type": "Answer",
                    text: "Yes. Workbench generates professional PDF exports: a full portfolio, a clinical report, and a shift report, plus CSV and JSON exports. All generated on your device.",
                },
            },
            {
                "@type": "Question",
                name: "Does Workbench work on iPhone?",
                acceptedAnswer: {
                    "@type": "Answer",
                    text: "Workbench runs in your phone's browser on both Android and iPhone. Install it to your home screen for an app-like experience, including shift alarms.",
                },
            },
        ],
    },
];

/* ─────────────────────────────────────────────────────────────
   Small helpers
   ───────────────────────────────────────────────────────────── */
const fadeUp = {
    hidden: { opacity: 0, y: 16 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.22, ease: [0.2, 0.7, 0.2, 1] as const } },
};

function SectionLabel({ children }: { children: React.ReactNode }) {
    return (
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground mb-3">
            {children}
        </p>
    );
}

function OpenCTA({ onClick }: { onClick: () => void }) {
    return (
        <button
            onClick={onClick}
            className="inline-flex items-center justify-center gap-2
                 px-6 py-3.5 rounded-xl bg-primary hover:opacity-90
                 text-primary-foreground text-[14px] font-bold
                 active:scale-[0.98] transition-transform duration-150
                 shadow-[0_2px_8px_rgba(0,0,0,0.06)]"
            style={{ touchAction: "manipulation" }}
        >
            Open Workbench <ArrowRight className="w-4 h-4" strokeWidth={2.4} />
        </button>
    );
}

/* ─────────────────────────────────────────────────────────────
   Page
   ───────────────────────────────────────────────────────────── */
export default function WorkbenchLanding() {
    const nav = useNavigate();
    const reduce = useReducedMotion();

    const go = () => nav("/workbench");
    // Hide page scrollbar while this landing is mounted
    useEffect(() => {
        const style = document.createElement("style");
        style.id = "hide-scrollbar-workbench-landing";
        style.textContent = `
    html::-webkit-scrollbar,
    body::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }
    html, body { scrollbar-width: none !important; -ms-overflow-style: none !important; }
  `;
        document.head.appendChild(style);
        return () => {
            document.getElementById("hide-scrollbar-workbench-landing")?.remove();
        };
    }, []);
    const goBack = () => {
        // Prefer real history if available, else go to root
        if (window.history.length > 1) nav(-1);
        else nav("/");
    };

    /* ── Feature blocks ───────────────────────────────────── */
    const features = [
        {
            icon: CalendarDays,
            title: "One calendar for everything",
            body: "Tasks, shifts, placements, and expiring documents all land on the same timeline. Today, overdue, upcoming. Nothing slips because it was in the wrong app.",
        },
        {
            icon: Clock,
            title: "Shifts that track the hours you forget",
            body: "Record a shift once. Workbench calculates hours accurately, including shifts that cross midnight, night-shift premiums, and overtime. It remembers the allowances so you don't have to.",
        },
        {
            icon: Stethoscope,
            title: "A clinical logbook that respects the ward",
            body: "Log procedures observed, assisted, or performed independently. Add reflections and learning outcomes. Everything is de-identified by design. You record the skill, never the patient.",
        },
        {
            icon: FileText,
            title: "A portfolio you can actually hand over",
            body: "Three years of shifts and clinical hours become a professional PDF portfolio on graduation day. One click, generated on your device, ready for an interviewer or your NCK file.",
        },
        {
            icon: WifiOff,
            title: "Works when the internet doesn't",
            body: "Your phone is the primary workspace. Log a shift on the ward, write a note in a matatu, complete a task at home. No connection required for any of it.",
        },
        {
            icon: FolderLock,
            title: "Documents that stay yours",
            body: "CVs, certificates, licences, IDs. Stored locally on your device with expiry reminders. Nothing is uploaded unless you turn on the optional cloud backup.",
        },
    ];

    /* ── FAQ ──────────────────────────────────────────────── */
    const faqs = [
        {
            q: "Is Workbench free?",
            a: "Yes. Every feature works without paying. Tasks, shifts, alarms, clinical logbook, document organiser, finance tracker, and PDF exports are all free, forever. The only paid feature is optional cloud backup and cross-device sync.",
        },
        {
            q: "Does it work offline?",
            a: "Completely. Your phone is the primary workspace. You can log shifts, complete tasks, write notes, and generate a portfolio PDF with no internet connection.",
        },
        {
            q: "Will my data be backed up?",
            a: "Your data lives on your device by default. If you want a backup and to sync across devices, premium cloud backup is available as an optional add-on. You are never required to enable it.",
        },
        {
            q: "Is it safe for clinical data?",
            a: "The logbook is de-identified by design. No patient names, ever. Workbench is not an electronic patient record and should not be used as one. Documents stay on your device unless you opt in to backup.",
        },
        {
            q: "Can I export my records?",
            a: "Yes. Generate a professional PDF portfolio, a clinical report, a shift report, plus CSV and JSON exports. All generated on your device.",
        },
        {
            q: "Does it work on iPhone?",
            a: "Workbench runs in your phone's browser on both Android and iPhone. Install it to your home screen for an app-like experience, including shift alarms that ring like a call.",
        },
    ];

    return (
        <>
            <Helmet>
                <title>Nursing App Kenya | Workbench by Medrae</title>
                <meta
                    name="description"
                    content="Workbench is a free, offline-first app for Kenyan nurses and nursing students. Tasks, shifts, clinical logbook, portfolio exports. Private by design."
                />
                <link rel="canonical" href="https://medrae-nursing.vercel.app/for/workbench" />

                <meta property="og:type" content="website" />
                <meta property="og:locale" content="en_KE" />
                <meta property="og:site_name" content="Medrae Nursing" />
                <meta property="og:title" content="Workbench: your nursing career, organised" />
                <meta
                    property="og:description"
                    content="Free, offline-first app for Kenyan nurses and nursing students. Tasks, shifts, clinical logbook, portfolio exports. Private by design."
                />
                <meta property="og:url" content="https://medrae-nursing.vercel.app/for/workbench" />
                <meta
                    property="og:image"
                    content="https://medrae-nursing.vercel.app/og/workbench-og.png"
                />
                <meta property="og:image:width" content="1200" />
                <meta property="og:image:height" content="630" />
                <meta property="og:image:alt" content="Medrae Workbench, nursing productivity app" />

                <meta name="twitter:card" content="summary_large_image" />
                <meta name="twitter:title" content="Workbench: your nursing career, organised" />
                <meta
                    name="twitter:description"
                    content="Free, offline-first app for Kenyan nurses and nursing students. Tasks, shifts, clinical logbook, portfolio exports."
                />
                <meta
                    name="twitter:image"
                    content="https://medrae-nursing.vercel.app/og/workbench-og.png"
                />

                <script type="application/ld+json">{JSON.stringify(JSON_LD)}</script>
            </Helmet>

            <div className="min-h-screen w-full bg-background text-foreground overflow-x-hidden">

                {/* ── NAV (solid, not transparent) ─────────────────── */}
                <nav className="fixed top-0 inset-x-0 z-50 bg-background
                                shadow-none">
                    <div className="max-w-6xl mx-auto px-4 md:px-8 h-16 flex items-center gap-3">

                        {/* Back button, left */}
                        <button
                            onClick={goBack}
                            aria-label="Back"
                            className="inline-flex items-center gap-1.5
                                       px-3 py-2 rounded-xl
                                       hover:bg-muted active:scale-[0.97]
                                       transition-all duration-150
                                       text-[13px] font-bold text-foreground/80"
                            style={{ touchAction: "manipulation" }}
                        >
                            <ArrowLeft className="w-4 h-4" strokeWidth={2.4} />
                            <span className="hidden sm:inline">Back</span>
                        </button>

                        {/* Brand, centered */}
                        <Link to="/" className="flex items-center gap-2.5 mx-auto">
                            <img
                                src="/pwa-192x192.jpeg"
                                alt="Medrae"
                                className="h-8 w-8 rounded-lg"
                            />
                            <span className="text-[15px] font-bold tracking-tight hidden sm:inline">
                                Medrae <span className="text-muted-foreground font-medium">Workbench</span>
                            </span>
                        </Link>

                        {/* Desktop links + CTA */}
                        <div className="hidden md:flex items-center gap-5">
                            <a href="#features" className="text-[13px] font-medium text-muted-foreground hover:text-foreground transition-colors">
                                Features
                            </a>
                            <a href="#privacy" className="text-[13px] font-medium text-muted-foreground hover:text-foreground transition-colors">
                                Privacy
                            </a>
                            <a href="#pricing" className="text-[13px] font-medium text-muted-foreground hover:text-foreground transition-colors">
                                Pricing
                            </a>
                            <a href="#faq" className="text-[13px] font-medium text-muted-foreground hover:text-foreground transition-colors">
                                FAQ
                            </a>
                            <button
                                onClick={go}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl
                                           bg-primary text-primary-foreground
                                           text-[13px] font-bold
                                           active:scale-[0.98] transition-transform duration-150"
                                style={{ touchAction: "manipulation" }}
                            >
                                Open <ArrowRight className="w-3.5 h-3.5" strokeWidth={2.4} />
                            </button>
                        </div>

                        {/* Mobile: single CTA */}
                        <button
                            onClick={go}
                            className="md:hidden inline-flex items-center gap-1.5 px-4 py-2 rounded-xl
                                       bg-primary text-primary-foreground
                                       text-[12.5px] font-bold
                                       active:scale-[0.98] transition-transform duration-150"
                            style={{ touchAction: "manipulation" }}
                        >
                            Open <ArrowRight className="w-3.5 h-3.5" strokeWidth={2.4} />
                        </button>
                    </div>
                </nav>

                <div className="h-16" aria-hidden />

                <main className="max-w-6xl mx-auto px-5 md:px-8">

                    {/* ── HERO ───────────────────────────────────────── */}
                    <section id="home" className="pt-8 md:pt-16 pb-16 md:pb-24">
                        <motion.div
                            initial={reduce ? false : "hidden"}
                            animate="visible"
                            variants={fadeUp}
                            className="max-w-3xl"
                        >
                            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-muted-foreground mb-5">
                                Built for Kenyan nursing
                            </p>
                            <h1 className="text-[34px] sm:text-5xl lg:text-[64px] font-bold tracking-[-0.03em] leading-[1.02]">
                                Your nursing career,
                                <br />
                                <span className="text-primary">organised, even when</span>
                                <br />
                                the internet isn't.
                            </h1>
                            <p className="mt-6 text-[15px] md:text-[17px] text-muted-foreground leading-relaxed max-w-2xl">
                                Workbench is one place for your tasks, shifts, clinical logbook,
                                documents, and finance, designed for how nurses actually work in Kenya.
                                Free forever. Offline by default. Private by design.
                            </p>

                            <div className="mt-8 flex flex-col sm:flex-row gap-3">
                                <OpenCTA onClick={go} />
                                <button
                                    onClick={() => document.getElementById("features")?.scrollIntoView({ behavior: "smooth" })}
                                    className="inline-flex items-center justify-center
                                               px-6 py-3.5 rounded-xl bg-muted hover:bg-muted/70
                                               text-foreground text-[14px] font-bold
                                               active:scale-[0.98] transition-transform duration-150"
                                    style={{ touchAction: "manipulation" }}
                                >
                                    See what's inside
                                </button>
                            </div>

                            <p className="mt-5 text-[12.5px] text-muted-foreground">
                                Free to open. No credit card. No account required to look around.
                            </p>
                        </motion.div>
                    </section>

                    {/* ── PROBLEM ───────────────────────────────────── */}
                    <section className="pb-20 md:pb-28">
                        <div className="max-w-3xl space-y-5 text-[16px] md:text-[18px] leading-relaxed text-foreground/80">
                            <p>
                                Your placement hours are in a notebook. Your shift notes are in a
                                WhatsApp group. Your certificates are in a folder you haven't seen
                                since second year. Your clinical logbook has a coffee stain on page 14.
                            </p>
                            <p>
                                Nursing is already hard. Keeping track of it shouldn't be the hardest part.
                            </p>
                        </div>
                    </section>

                    {/* ── FEATURES ──────────────────────────────────── */}
                    <section id="features" className="pb-20 md:pb-28">
                        <SectionLabel>What's inside</SectionLabel>
                        <h2 className="text-[26px] md:text-[38px] font-bold tracking-[-0.02em] leading-tight max-w-3xl">
                            Everything a nurse needs to keep track of, in one quiet app.
                        </h2>

                        <div className="mt-10 md:mt-14 grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-6">
                            {features.map((f, i) => {
                                const Icon = f.icon;
                                return (
                                    <motion.div
                                        key={f.title}
                                        initial={reduce ? false : "hidden"}
                                        whileInView="visible"
                                        viewport={{ once: true, margin: "-60px" }}
                                        variants={fadeUp}
                                        transition={{ delay: i * 0.03 }}
                                        className="bg-card rounded-2xl p-6 md:p-7
                                                   shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
                                    >
                                        <div className="w-10 h-10 rounded-xl bg-primary/10
                                                        flex items-center justify-center mb-4">
                                            <Icon className="w-5 h-5 text-primary" strokeWidth={2.2} />
                                        </div>
                                        <h3 className="text-[15px] md:text-[16px] font-bold leading-snug">
                                            {f.title}
                                        </h3>
                                        <p className="mt-2 text-[13.5px] md:text-[14px] text-muted-foreground leading-relaxed">
                                            {f.body}
                                        </p>
                                    </motion.div>
                                );
                            })}
                        </div>
                    </section>

                    {/* ── RING-LIKE-A-CALL HIGHLIGHT ────────────────── */}
                    <section className="pb-20 md:pb-28">
                        <div className="rounded-3xl bg-foreground text-background
                                        p-8 md:p-14 overflow-hidden relative">
                            <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] gap-10 items-center">

                                <div>
                                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-background/60 mb-4">
                                        The shift alarm
                                    </p>
                                    <h2 className="text-[26px] md:text-[40px] font-bold tracking-[-0.02em] leading-[1.1]">
                                        It rings like a phone call.
                                        <br />
                                        <span className="text-background/60">Not like a notification.</span>
                                    </h2>
                                    <p className="mt-6 text-[14.5px] md:text-[15.5px] text-background/80 leading-relaxed max-w-lg">
                                        Your shift starts at 6pm. Workbench rings at 5:30. Full screen,
                                        loud, and it works even when the app is closed and your phone is
                                        locked. The same way a real shift handover would remind you.
                                        Loudly.
                                    </p>
                                    <div className="mt-6 flex items-center gap-2 text-[12px] font-semibold text-background/70">
                                        <Bell className="w-3.5 h-3.5" strokeWidth={2.4} />
                                        Scheduled at the OS level. Fires even when Workbench is closed.
                                    </div>
                                </div>

                                {/* Alarm mock */}
                                <div className="relative">
                                    <div className="rounded-[28px] bg-background text-foreground
                                                    shadow-[0_8px_40px_rgba(0,0,0,0.25)]
                                                    p-6 max-w-[300px] mx-auto">
                                        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
                                            Workbench alarm
                                        </p>
                                        <p className="text-[48px] font-bold tabular-nums leading-none tracking-tighter mt-2">
                                            17:30
                                        </p>
                                        <p className="text-[14px] font-semibold mt-3">
                                            Shift starts in 30 minutes
                                        </p>
                                        <p className="text-[12.5px] text-muted-foreground mt-1">
                                            Night shift, Ward 4B, 18:00 to 06:00
                                        </p>
                                        <div className="mt-5 flex items-center gap-2">
                                            <div className="flex-1 h-11 rounded-xl bg-primary
                                                            flex items-center justify-center
                                                            text-[13px] font-bold text-primary-foreground">
                                                Snooze 5 min
                                            </div>
                                            <div className="w-11 h-11 rounded-xl bg-muted
                                                            flex items-center justify-center">
                                                <Check className="w-4 h-4" strokeWidth={2.6} />
                                            </div>
                                        </div>
                                    </div>
                                </div>

                            </div>
                        </div>
                    </section>

                    {/* ── PORTFOLIO STORY ──────────────────────────── */}
                    <section className="pb-20 md:pb-28">
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16 items-center">
                            <div>
                                <SectionLabel>The portfolio</SectionLabel>
                                <h2 className="text-[26px] md:text-[38px] font-bold tracking-[-0.02em] leading-tight">
                                    Three years of Workbench.
                                    <br />
                                    <span className="text-primary">One professional portfolio.</span>
                                </h2>
                                <p className="mt-6 text-[14.5px] md:text-[15.5px] text-muted-foreground leading-relaxed">
                                    Every shift you log, every procedure you record, every reflection
                                    you write. It's all building toward a PDF you can hand to an
                                    interviewer, attach to an NCK application, or keep as proof of
                                    the hours you actually worked.
                                </p>
                                <p className="mt-4 text-[14.5px] md:text-[15.5px] text-muted-foreground leading-relaxed">
                                    Generated on your device. Export it as PDF, or take the raw CSV
                                    and JSON with you. Your records are yours, in a format anyone can open.
                                </p>
                            </div>

                            {/* Portfolio mock */}
                            <div className="rounded-2xl bg-card
                                            shadow-[0_2px_8px_rgba(0,0,0,0.06)]
                                            p-6 md:p-8 max-w-md w-full mx-auto lg:mx-0">
                                <div className="flex items-center gap-3 pb-4">
                                    <div className="w-9 h-9 rounded-lg bg-primary/10
                                                    flex items-center justify-center">
                                        <FileText className="w-4 h-4 text-primary" strokeWidth={2.4} />
                                    </div>
                                    <div>
                                        <p className="text-[13px] font-bold">Clinical portfolio</p>
                                        <p className="text-[11px] text-muted-foreground">Generated on-device</p>
                                    </div>
                                </div>
                                <div className="space-y-2.5">
                                    {[
                                        ["Total clinical hours", "1,248 hrs"],
                                        ["Placements completed", "6"],
                                        ["Procedures logged", "312"],
                                        ["Reflections written", "48"],
                                        ["Verified competencies", "24"],
                                    ].map(([k, v]) => (
                                        <div key={k} className="flex items-baseline justify-between py-1.5">
                                            <span className="text-[12.5px] text-muted-foreground">{k}</span>
                                            <span className="text-[13px] font-bold tabular-nums">{v}</span>
                                        </div>
                                    ))}
                                </div>
                                <div className="mt-4 h-11 rounded-xl bg-primary
                                                flex items-center justify-center
                                                text-[13px] font-bold text-primary-foreground">
                                    Download portfolio PDF
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* ── PRICING ──────────────────────────────────── */}
                    <section id="pricing" className="pb-20 md:pb-28">
                        <div className="max-w-3xl">
                            <SectionLabel>Pricing</SectionLabel>
                            <h2 className="text-[26px] md:text-[38px] font-bold tracking-[-0.02em] leading-tight">
                                Free forever. Backup when you're ready.
                            </h2>
                            <p className="mt-5 text-[14.5px] md:text-[15.5px] text-muted-foreground leading-relaxed">
                                Every feature on this page works without paying a shilling. The only
                                paid feature is cloud backup and cross-device sync, and it's clearly
                                labelled as optional in the app. No fake "Pro" tier. No hidden features
                                behind a paywall. No dark patterns.
                            </p>
                        </div>

                        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5 max-w-3xl">
                            <div className="bg-card rounded-2xl p-6 md:p-7
                                            shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-600">
                                    Free, Forever
                                </p>
                                <p className="text-[32px] font-bold tracking-tight mt-2 tabular-nums">
                                    KES 0
                                </p>
                                <ul className="mt-5 space-y-2.5">
                                    {[
                                        "Tasks, calendar, shifts",
                                        "Full-screen shift alarms",
                                        "Clinical logbook and placements",
                                        "Documents with expiry reminders",
                                        "Finance tracker in KES",
                                        "PDF, CSV, JSON exports",
                                        "Offline-first on every device",
                                    ].map((line) => (
                                        <li key={line} className="flex items-start gap-2 text-[13px]">
                                            <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" strokeWidth={2.6} />
                                            <span className="text-foreground/85">{line}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            <div className="bg-primary/5 rounded-2xl p-6 md:p-7
                                            shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
                                    Optional, Cloud backup
                                </p>
                                <p className="text-[32px] font-bold tracking-tight mt-2 tabular-nums">
                                    Paid add-on
                                </p>
                                <ul className="mt-5 space-y-2.5">
                                    {[
                                        "Encrypted backup to the cloud",
                                        "Sync across phones and tablets",
                                        "Restore on a new device",
                                        "Your local data stays primary",
                                        "Turn it off at any time",
                                    ].map((line) => (
                                        <li key={line} className="flex items-start gap-2 text-[13px]">
                                            <Lock className="w-4 h-4 text-primary shrink-0 mt-0.5" strokeWidth={2.4} />
                                            <span className="text-foreground/85">{line}</span>
                                        </li>
                                    ))}
                                </ul>
                                <p className="mt-5 text-[11.5px] text-muted-foreground leading-relaxed">
                                    Everything above still works without it. Backup is for peace of mind,
                                    not for access.
                                </p>
                            </div>
                        </div>
                    </section>

                    {/* ── PRIVACY ──────────────────────────────────── */}
                    <section id="privacy" className="pb-20 md:pb-28">
                        <div className="max-w-3xl">
                            <SectionLabel>Privacy</SectionLabel>
                            <h2 className="text-[26px] md:text-[38px] font-bold tracking-[-0.02em] leading-tight">
                                Your patients aren't our data.
                            </h2>
                            <div className="mt-6 space-y-5 text-[14.5px] md:text-[15.5px] text-muted-foreground leading-relaxed">
                                <p>
                                    The clinical logbook is de-identified by design. You record the
                                    procedure, the reflection, the learning outcome. Never a name,
                                    never an identifier. Workbench never asks for patient data and
                                    never encourages it.
                                </p>
                                <p>
                                    Your documents stay on your device. Your notes stay on your device.
                                    Your logbook stays on your device. We don't see any of it, because
                                    we don't store any of it.
                                </p>
                                <p>
                                    Workbench is <strong className="text-foreground">not</strong> an electronic
                                    patient record, and it's not a replacement for official school or
                                    employer records. It's a personal logbook, one that's honest about
                                    what it is and what it isn't.
                                </p>
                            </div>

                            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-[12.5px] text-foreground/70">
                                <span className="inline-flex items-center gap-1.5">
                                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" strokeWidth={2.4} />
                                    De-identified logbook
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <Lock className="w-3.5 h-3.5 text-emerald-600" strokeWidth={2.4} />
                                    Documents stay on-device
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <WifiOff className="w-3.5 h-3.5 text-emerald-600" strokeWidth={2.4} />
                                    No mandatory cloud
                                </span>
                            </div>
                        </div>
                    </section>

                    {/* ── TRUST / BUILT BY ─────────────────────────── */}
                    <section className="pb-20 md:pb-28">
                        <div className="rounded-2xl bg-muted/60 p-6 md:p-8 max-w-3xl">
                            <div className="flex items-start gap-4">
                                <div className="w-11 h-11 rounded-xl bg-primary/10
                                                flex items-center justify-center shrink-0">
                                    <GraduationCap className="w-5 h-5 text-primary" strokeWidth={2.2} />
                                </div>
                                <div>
                                    <p className="text-[14.5px] font-bold text-foreground">
                                        Built for Kenyan nursing, not generic productivity.
                                    </p>
                                    <p className="mt-1.5 text-[13px] text-muted-foreground leading-relaxed">
                                        KES currency. NCK-style workflows. KRCHN and nursing-council context.
                                        The same team that built Medrae Nursing, the exam-prep platform
                                        thousands of Kenyan nursing students already use, built Workbench
                                        as the second half of the story: the part that runs after the exam.
                                    </p>
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* ── FAQ ──────────────────────────────────────── */}
                    <section id="faq" className="pb-20 md:pb-28">
                        <div className="max-w-3xl">
                            <SectionLabel>Questions</SectionLabel>
                            <h2 className="text-[26px] md:text-[38px] font-bold tracking-[-0.02em] leading-tight">
                                Things people actually ask.
                            </h2>

                            <div className="mt-8 space-y-1">
                                {faqs.map((f) => (
                                    <details
                                        key={f.q}
                                        className="group rounded-xl bg-card
                                                   shadow-[0_1px_2px_rgba(0,0,0,0.04)]
                                                   open:bg-muted/40 transition-colors"
                                    >
                                        <summary className="list-none cursor-pointer
                                                            flex items-center justify-between
                                                            px-5 py-4 rounded-xl">
                                            <span className="text-[14px] font-semibold pr-4">{f.q}</span>
                                            <ChevronDown
                                                className="w-4 h-4 text-muted-foreground shrink-0
                                                           transition-transform duration-200 group-open:rotate-180"
                                                strokeWidth={2.4}
                                            />
                                        </summary>
                                        <div className="px-5 pb-5 text-[13.5px] text-muted-foreground leading-relaxed">
                                            {f.a}
                                        </div>
                                    </details>
                                ))}
                            </div>
                        </div>
                    </section>

                    {/* ── FINAL CTA ────────────────────────────────── */}
                    <section className="pb-24 md:pb-32">
                        <div className="text-center max-w-2xl mx-auto">
                            <h2 className="text-[28px] md:text-[40px] font-bold tracking-[-0.02em] leading-tight">
                                Free. Offline. Yours.
                            </h2>
                            <p className="mt-4 text-[14.5px] md:text-[16px] text-muted-foreground leading-relaxed">
                                Open Workbench and start with one shift, one task, one note.
                                Your portfolio builds itself from there.
                            </p>
                            <div className="mt-8 flex justify-center">
                                <OpenCTA onClick={go} />
                            </div>
                        </div>
                    </section>

                </main>

                {/* ── SHARED FOOTER ──────────────────────────────── */}
                <SiteFooter />
            </div>
        </>
    );
}