// src/components/index/SiteFooter.tsx
import { useNavigate } from "react-router-dom";
import { useState } from "react";
import {
    ArrowRight, Mail, Phone, MessageSquare, ExternalLink, Shield, CheckCircle,
    Facebook, Linkedin, Instagram, Twitter, ChevronDown, Briefcase,
} from "lucide-react";

type FooterLink = { label: string; to?: string; soon?: boolean };

const PLATFORM: FooterLink[] = [
    { label: "Workbench", to: "/for/workbench" },          // ← new — top of platform
    { label: "Student Dashboard", to: "/dashboard/student" },
    { label: "Feed", to: "/feed" },
    { label: "Medrae Quizzes", to: "/Medrae-quizzes" },
    { label: "MedTube", to: "/medtube" },
    { label: "Live Classes", to: "/live-classes" },
    { label: "Institutional Exams", to: "/tutor/exams" },
    { label: "Announcements", to: "/announcements" },
    { label: "Notifications", to: "/notifications" },
    { label: "NursMartt Marketplace", to: "/market" },
    { label: "Survival Hub", to: "/survival-hub" },
    { label: "Exam Centers", to: "/survival-hub/exam-centers" },
    { label: "Housing Board", to: "/survival-hub/housing" },
    { label: "Hospital Placements", to: "/survival-hub/placements" },
    { label: "Exam Buddies", to: "/survival-hub/buddies" },
];

const LEARNING: FooterLink[] = [
    { label: "DCHN / BSN / KRN Curriculum", to: "/nursing" },
    { label: "Unit-Based Revision", to: "/nursing" },
    { label: "Topic Search", to: "/nursing/search" },
    { label: "Study Progress", to: "/progress" },
    { label: "My Mistakes", to: "/my-mistakes" },
    { label: "Assessments", to: "/assessments" },
    { label: "Assessment History", to: "/assessments/history" },
    { label: "Clinical Assessment Notes", to: "/assessment-notes" },
    { label: "Last-Minute Reader", to: "/last-minute" },
    { label: "AI Assistant", to: "/ai-assistant" },
    { label: "Calendar", to: "/calendar" },
    { label: "Resources", to: "/resources" },
    { label: "Study Challenges", to: "/challenge" },
    { label: "Simulation Mode", to: "/simulation/candidate" },
    { label: "Exam Results", to: "/exam/results" },
];

const CPD: FooterLink[] = [
    { label: "CPD Dashboard", to: "/cpd" },
    { label: "CPD Activity Catalog", to: "/cpd/catalog" },
    { label: "My CPD Progress", to: "/cpd/progress" },
    { label: "My Certificates", to: "/cpd/certificates" },
    { label: "Verify a Certificate", to: "/cpd/verify" },
    { label: "My Bookmarks", to: "/cpd/bookmarks" },
    { label: "Apply as Contributor", to: "/cpd/apply" },
    { label: "My Activities (Contributor)", to: "/cpd/admin/activities" },
    { label: "Completions (Admin)", to: "/cpd/admin/completions" },
];

const COINS: FooterLink[] = [
    { label: "MedraeCoins Overview", to: "/medrae-coins" },
    { label: "Earn as a Student", to: "/medrae-coins#student-details" },
    { label: "Earn as a Contributor", to: "/medrae-coins#staff-details" },
    { label: "Coins Policy (CPD)", to: "/cpd/coins-policy" },
    { label: "Redeem Coins", to: "/cpd/redeem" },
    { label: "My Wallet", to: "/wallet" },
    { label: "Learn about Coins", to: "/wallet/learn" },
];

const GROUPPAY: FooterLink[] = [
    { label: "GroupPay Home", to: "/grouppay" },
    { label: "Create a Group", to: "/grouppay/create" },
    { label: "My Subscription", to: "/subscription" },
    { label: "Group Pricing", to: "/grouppay" },
];

const GUIDES: FooterLink[] = [
    { label: "Nursing Revision in Kenya", to: "/nursing-revision-kenya" },
    { label: "NCK Exam Revision", to: "/nck-exam-revision" },
    { label: "NCK Exam Questions", to: "/nck-exam-questions" },
    { label: "NCK Past Papers", to: "/nck-past-papers" },
    { label: "NCK Exam Preparation", to: "/nck-exam-preparation" },
    { label: "KRCHN Revision", to: "/krchn-revision" },
    { label: "Medrae Merit Cup", to: "/medrae-nursing-merit-cup" },
];

const ACCOUNT: FooterLink[] = [
    { label: "Login", to: "/login" },
    { label: "Create Account", to: "/register" },
    { label: "My Profile", to: "/profile" },
    { label: "Settings", to: "/settings" },
    { label: "Analytics", to: "/analytics" },
    { label: "Referral Program", to: "/share" },
    { label: "Streak Restore", to: "/streak/restore" },
    { label: "Feedback", to: "/feedback" },
    { label: "Help Center", to: "/help" },
    { label: "User Guide", to: "/guide" },
];

const LEGAL: FooterLink[] = [
    { label: "Terms & Conditions", to: "/terms" },
    { label: "Privacy Policy", to: "/privacy" },
    { label: "Cookie Policy", to: "/cookies" },
    { label: "MedraeCoins Policy", to: "/cpd/coins-policy" },
];

/* ── A collapsible column ── */
function FooterColumn({ title, links, open, onToggle }: {
    title: string;
    links: FooterLink[];
    open: boolean;
    onToggle: () => void;
}) {
    const navigate = useNavigate();
    return (
        <div className="py-3 md:py-0">
            <button
                onClick={onToggle}
                className="w-full flex items-center justify-between gap-2 md:cursor-default md:pointer-events-none"
                style={{ touchAction: "manipulation" }}
            >
                <h3 className="font-bold text-[11px] md:text-xs uppercase tracking-[0.15em]"
                    style={{ color: "#e6edf3" }}>
                    {title}
                </h3>
                <ChevronDown
                    className={`w-4 h-4 md:hidden transition-transform ${open ? "rotate-180" : ""}`}
                    style={{ color: "#8b949e" }}
                />
            </button>
            <ul className={`mt-2 md:mt-4 space-y-1.5 md:space-y-2 text-[11px] md:text-[12.5px]
                            overflow-hidden transition-all md:!block
                            ${open ? "block" : "hidden md:block"}`}>
                {links.map((link) => (
                    <li key={link.label}>
                        {link.soon ? (
                            <span className="text-[10px] uppercase tracking-wider font-bold"
                                style={{ color: "#6e7681" }}>
                                {link.label} · soon
                            </span>
                        ) : (
                            <button
                                onClick={() => navigate(link.to!)}
                                className="text-left hover:translate-x-0.5 transition-transform inline-block"
                                style={{ color: "#8b949e" }}
                            >
                                {link.label}
                            </button>
                        )}
                    </li>
                ))}
            </ul>
        </div>
    );
}

export default function SiteFooter() {
    const navigate = useNavigate();
    const currentYear = new Date().getFullYear();
    const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

    const toggle = (key: string) =>
        setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));

    return (
        <footer
            id="contact"
            className="pt-8 md:pt-12 px-4 md:px-6"
            style={{
                backgroundColor: "#0d1117",
                color: "#e6edf3",
                paddingBottom: "calc(7rem + env(safe-area-inset-bottom, 0px))",
            }}
        >
            <div className="max-w-7xl mx-auto">

                {/* ── BRAND + CTA (side-by-side, both as inner cards) ── */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 md:gap-5 mb-8 md:mb-12">

                    {/* Brand card */}
                    <div className="lg:col-span-7 rounded-2xl p-4 md:p-5"
                        style={{ backgroundColor: "#161b22" }}>
                        <div className="flex items-center gap-2.5 mb-3">
                            <img src="/pwa-192x192.jpeg" className="h-9 w-9 md:h-10 md:w-10 rounded-xl" alt="Medrae" />
                            <div>
                                <p className="text-lg md:text-xl font-bold leading-tight" style={{ color: "#e6edf3" }}>
                                    Medrae <span style={{ color: "#8b949e" }}>Nursing</span>
                                </p>
                                <p className="text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: "#6e7681" }}>
                                    Kenya Nursing Network
                                </p>
                            </div>
                        </div>

                        <p className="text-[12px] md:text-[13px] italic font-semibold mb-2" style={{ color: "#e6edf3" }}>
                            Care begins with love.
                        </p>

                        <p className="text-[12px] md:text-[13px] leading-relaxed max-w-md mb-4"
                            style={{ color: "#8b949e" }}>
                            One platform for every stage of your nursing career — from DCHN, BSN and KRN
                            studies through NCK licensure, CPD, and beyond. Revision, exams, community,
                            CPD portfolios, and Workbench — all in one place.
                        </p>

                        <div className="flex flex-wrap gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                            {[
                                { label: "DCHN", color: "#1f6feb" },
                                { label: "BSN", color: "#8957e5" },
                                { label: "KRN", color: "#3fb950" },
                                { label: "NCK", color: "#d29922" },
                                { label: "CPD", color: "#f85149" },
                                { label: "WORKBENCH", color: "#58a6ff" },
                            ].map((badge) => (
                                <span key={badge.label}
                                    className="px-2 py-1 rounded-full"
                                    style={{ backgroundColor: `${badge.color}22`, color: badge.color }}>
                                    {badge.label}
                                </span>
                            ))}
                        </div>

                        <div className="flex gap-3 mt-4">
                            <Facebook className="w-4 h-4 md:w-5 md:h-5 cursor-pointer hover:scale-110 transition-transform" style={{ color: "#6e7681" }} />
                            <Twitter className="w-4 h-4 md:w-5 md:h-5 cursor-pointer hover:scale-110 transition-transform" style={{ color: "#6e7681" }} />
                            <Linkedin className="w-4 h-4 md:w-5 md:h-5 cursor-pointer hover:scale-110 transition-transform" style={{ color: "#6e7681" }} />
                            <Instagram className="w-4 h-4 md:w-5 md:h-5 cursor-pointer hover:scale-110 transition-transform" style={{ color: "#6e7681" }} />
                        </div>
                    </div>

                    {/* CTA card — now a real inner card with room around it */}
                    <div className="lg:col-span-5 rounded-2xl p-4 md:p-5 flex flex-col justify-between"
                        style={{ backgroundColor: "#161b22" }}>
                        <div>
                            <p className="text-[10px] font-bold uppercase tracking-[0.2em] mb-1.5"
                                style={{ color: "#6e7681" }}>
                                Workbench · free
                            </p>
                            <p className="text-[14px] md:text-[15px] font-bold leading-snug"
                                style={{ color: "#e6edf3" }}>
                                Your own workspace for shifts, logbook, and portfolio.
                            </p>
                            <p className="text-[11px] md:text-[12px] mt-1.5 leading-relaxed"
                                style={{ color: "#8b949e" }}>
                                Free forever. Works offline. Private by design.
                            </p>
                        </div>

                        <div className="mt-4 flex flex-col sm:flex-row gap-2">
                            <button
                                onClick={() => navigate("/for/workbench")}
                                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl font-bold text-[12px] active:scale-[0.97] transition-transform"
                                style={{ backgroundColor: "#1f6feb", color: "#ffffff" }}
                                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = "#388bfd"; }}
                                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "#1f6feb"; }}
                            >
                                Explore Workbench <Briefcase className="w-3.5 h-3.5" />
                            </button>
                            <button
                                onClick={() => navigate("/register")}
                                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl font-bold text-[12px] active:scale-[0.97] transition-transform"
                                style={{ backgroundColor: "#238636", color: "#ffffff" }}
                                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = "#2ea043"; }}
                                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "#238636"; }}
                            >
                                Get started free <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    </div>
                </div>

                {/* ── MAIN SITEMAP ── */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-2 mb-10 md:mb-14">
                    <FooterColumn title="Platform" links={PLATFORM} open={!!openGroups.platform} onToggle={() => toggle("platform")} />
                    <FooterColumn title="Learning" links={LEARNING} open={!!openGroups.learning} onToggle={() => toggle("learning")} />
                    <FooterColumn title="CPD" links={CPD} open={!!openGroups.cpd} onToggle={() => toggle("cpd")} />
                    <FooterColumn title="MedraeCoins" links={COINS} open={!!openGroups.coins} onToggle={() => toggle("coins")} />
                    <FooterColumn title="GroupPay" links={GROUPPAY} open={!!openGroups.grouppay} onToggle={() => toggle("grouppay")} />
                    <FooterColumn title="Study Guides" links={GUIDES} open={!!openGroups.guides} onToggle={() => toggle("guides")} />
                    <FooterColumn title="My Account" links={ACCOUNT} open={!!openGroups.account} onToggle={() => toggle("account")} />
                    <FooterColumn title="Legal" links={LEGAL} open={!!openGroups.legal} onToggle={() => toggle("legal")} />
                </div>

                {/* ── REGULATORY / EXTERNAL PARTNERS (unchanged — already inner cards) ── */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4 mb-10 md:mb-14">
                    {[
                        {
                            title: "Nursing Council of Kenya (NCK)",
                            desc: "Official regulator for nursing licensure, CPD requirements, and professional standards in Kenya.",
                            link: "https://www.nckenya.com",
                            linkText: "Visit NCK",
                        },
                        {
                            title: "Kenya Medical Training College (KMTC)",
                            desc: "National network of nursing colleges. Our curriculum aligns with KMTC and Ministry of Health standards.",
                            link: "https://www.kmtc.ac.ke",
                            linkText: "Visit KMTC",
                        },
                        {
                            title: "NCLEX & Global Pathways",
                            desc: "Preparing to work abroad? Explore NCLEX-RN requirements and international licensing pathways.",
                            link: "https://www.ncsbn.org/nclex.htm",
                            linkText: "Visit NCSBN",
                        },
                    ].map((card, i) => (
                        <div key={i} className="p-4 rounded-2xl" style={{ backgroundColor: "#161b22" }}>
                            <h4 className="font-bold mb-1.5 text-[12px] md:text-[13px]" style={{ color: "#e6edf3" }}>
                                {card.title}
                            </h4>
                            <p className="text-[11px] leading-relaxed mb-3" style={{ color: "#8b949e" }}>
                                {card.desc}
                            </p>
                            <a href={card.link} target="_blank" rel="noopener noreferrer"
                                className="text-[11px] font-bold inline-flex items-center gap-1 hover:gap-2 transition-all"
                                style={{ color: "#e6edf3" }}>
                                {card.linkText} <ExternalLink className="w-3 h-3" />
                            </a>
                        </div>
                    ))}
                </div>

                {/* ── BOTTOM: 3 tidy inner cards — contact, legal, trust ── */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4 mb-6">

                    {/* Contact card */}
                    <div className="rounded-2xl p-4" style={{ backgroundColor: "#161b22" }}>
                        <p className="text-[10px] font-bold uppercase tracking-[0.2em] mb-2.5"
                            style={{ color: "#6e7681" }}>
                            Contact
                        </p>
                        <div className="space-y-2 text-[11px] md:text-[12px]">
                            <a href="mailto:medraenursing@gmail.com"
                                className="flex items-center gap-2 hover:underline"
                                style={{ color: "#e6edf3" }}>
                                <Mail className="w-3.5 h-3.5 shrink-0" style={{ color: "#8b949e" }} />
                                <span className="truncate">medraenursing@gmail.com</span>
                            </a>
                            <a href="tel:0717517371" className="flex items-center gap-2 hover:underline"
                                style={{ color: "#e6edf3" }}>
                                <Phone className="w-3.5 h-3.5 shrink-0" style={{ color: "#8b949e" }} />
                                <span>0717 517 371</span>
                            </a>
                            <a href="https://wa.me/254704473503" target="_blank" rel="noopener noreferrer"
                                className="flex items-center gap-2 hover:underline font-bold"
                                style={{ color: "#3fb950" }}>
                                <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                                <span>WhatsApp · 0704 473 503</span>
                            </a>
                        </div>
                    </div>

                    {/* Legal agreement card */}
                    <div className="rounded-2xl p-4" style={{ backgroundColor: "#161b22" }}>
                        <p className="text-[10px] font-bold uppercase tracking-[0.2em] mb-2.5"
                            style={{ color: "#6e7681" }}>
                            By using Medrae
                        </p>
                        <div className="flex items-start gap-2">
                            <CheckCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: "#3fb950" }} />
                            <p className="text-[11px] md:text-[12px] leading-relaxed" style={{ color: "#8b949e" }}>
                                You agree to our{" "}
                                <button onClick={() => navigate("/terms")} className="font-bold hover:underline" style={{ color: "#e6edf3" }}>Terms</button>
                                {", "}
                                <button onClick={() => navigate("/privacy")} className="font-bold hover:underline" style={{ color: "#e6edf3" }}>Privacy Policy</button>
                                {", and "}
                                <button onClick={() => navigate("/cookies")} className="font-bold hover:underline" style={{ color: "#e6edf3" }}>Cookie Policy</button>.
                            </p>
                        </div>
                    </div>

                    {/* Trust card */}
                    <div className="rounded-2xl p-4" style={{ backgroundColor: "#161b22" }}>
                        <p className="text-[10px] font-bold uppercase tracking-[0.2em] mb-2.5"
                            style={{ color: "#6e7681" }}>
                            Trust
                        </p>
                        <div className="flex items-start gap-2">
                            <Shield className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: "#3fb950" }} />
                            <div>
                                <p className="text-[11px] md:text-[12px] font-bold leading-snug"
                                    style={{ color: "#e6edf3" }}>
                                    Data protected
                                </p>
                                <p className="text-[10.5px] leading-relaxed mt-0.5"
                                    style={{ color: "#8b949e" }}>
                                    Kenya DPA 2019 compliant. Your documents stay on your device.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* ── COPYRIGHT LINE (quiet, no border strip) ── */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 text-[10px] md:text-[11px] pt-2"
                    style={{ color: "#8b949e" }}>
                    <div>
                        <p>© {currentYear} Medrae Kenya · All rights reserved · Made for nurses, by nurses.</p>
                        <p className="italic font-semibold mt-1" style={{ color: "#e6edf3" }}>
                            We learn with love. We care with heart.
                        </p>
                    </div>
                    <p className="font-bold uppercase tracking-[0.2em] text-center md:text-right"
                        style={{ color: "#6e7681" }}>
                        Learn · Practice · Advance
                    </p>
                </div>
            </div>
        </footer>
    );
}