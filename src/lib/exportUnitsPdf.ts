import { jsPDF } from "jspdf";
import type { PaperData, Curriculum } from "@/hooks/useUnits";

const LOGO_SRC = "/pwaa-512x512.png";
const BRAND_RED = "#DC2626";
const BRAND_BLACK = "#000000";

async function loadLogoDataUrl(): Promise<string | null> {
    if (typeof window === "undefined") return null;
    try {
        return await new Promise<string | null>((resolve) => {
            const img = new Image();
            img.crossOrigin = "anonymous";
            img.onload = () => {
                try {
                    const canvas = document.createElement("canvas");
                    canvas.width = img.naturalWidth || 256;
                    canvas.height = img.naturalHeight || 256;
                    const ctx = canvas.getContext("2d");
                    if (!ctx) return resolve(null);
                    ctx.drawImage(img, 0, 0);
                    resolve(canvas.toDataURL("image/png"));
                } catch {
                    resolve(null);
                }
            };
            img.onerror = () => resolve(null);
            img.src = LOGO_SRC;
        });
    } catch {
        return null;
    }
}

/** Which curricula does this unit belong to? */
function unitCurricula(u: {
    curricula?: Curriculum[];
    curricula_count?: number;
}): Curriculum[] {
    if (Array.isArray(u.curricula) && u.curricula.length > 0) {
        return u.curricula.filter((c) => c === "BSN" || c === "KRCHN");
    }
    // Fallback for old cached data with no `curricula` array:
    if ((u.curricula_count ?? 1) >= 2) return ["BSN", "KRCHN"];
    return [];
}

/** Human label for the code line, given the unit and the section we're printing. */
function codeLabel(
    u: { code: string; curricula?: Curriculum[]; curricula_count?: number },
    section: Curriculum | null
): string {
    const cs = unitCurricula(u);
    if (cs.length >= 2) return `${u.code}  ·  Shared (BSN + KRCHN)`;
    if (cs.length === 1) return `${u.code}  ·  ${cs[0]} only`;
    // No curricula info (old cache) — don't claim anything
    if (section === "BSN" || section === "KRCHN") return `${u.code}  ·  ${section} only`;
    return u.code;
}

function headerLabel(curriculum: Curriculum): string {
    if (curriculum === "all") return "All Units";
    return `${curriculum} Unit List`;
}

export async function exportUnitsPdf(
    papers: PaperData[],
    curriculum: Curriculum
): Promise<void> {
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const M = 40;
    const W = doc.internal.pageSize.getWidth();
    const H = doc.internal.pageSize.getHeight();
    let y = M;

    // ── Branded header ──
    const logo = await loadLogoDataUrl();
    const logoSize = 56;

    if (logo) {
        try {
            doc.addImage(logo, "PNG", W / 2 - logoSize / 2, y, logoSize, logoSize);
            y += logoSize + 24; // clearance for the 22pt wordmark baseline
        } catch {
            /* fall through to text-only header */
        }
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);

    const medrae = "Medrae";
    const nursing = " Nursing";
    const medraeW = doc.getTextWidth(medrae);
    const nursingW = doc.getTextWidth(nursing);
    const totalW = medraeW + nursingW;
    const startX = W / 2 - totalW / 2;

    doc.setTextColor(BRAND_RED);
    doc.text(medrae, startX, y);
    doc.setTextColor(BRAND_BLACK);
    doc.text(nursing, startX + medraeW, y);
    doc.setTextColor(0);
    y += 26;

    // Subtitle
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text(headerLabel(curriculum), W / 2, y, { align: "center" });
    y += 16;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`Generated ${new Date().toLocaleString()}`, W / 2, y, { align: "center" });
    doc.setTextColor(0);
    y += 20;

    const totalUnits = papers.reduce((n, p) => n + p.units.length, 0);
    doc.setFontSize(11);
    doc.text(
        `${totalUnits} units across ${papers.length} sections`,
        W / 2,
        y,
        { align: "center" }
    );
    y += 18;

    const hr = () => {
        doc.setDrawColor(220);
        doc.line(M, y, W - M, y);
        y += 14;
    };
    hr();

    // ── Body ──
    // For "all", print two labeled sections (BSN first, then KRCHN).
    // For a single curriculum, print once with no section banner.
    const sections: Array<{ label: string | null; only: Curriculum | null }> =
        curriculum === "all"
            ? [
                { label: "BSN", only: "BSN" },
                { label: "KRCHN", only: "KRCHN" },
            ]
            : [{ label: null, only: curriculum as Curriculum }];

    for (const section of sections) {
        if (section.label) {
            // Section banner
            if (y > H - 120) { doc.addPage(); y = M; }
            doc.setFont("helvetica", "bold");
            doc.setFontSize(16);
            doc.setTextColor(BRAND_RED);
            doc.text(section.label, M, y);
            doc.setTextColor(0);
            y += 18;
            doc.setDrawColor(200);
            doc.line(M, y, W - M, y);
            y += 14;
        }

        for (const paper of papers) {
            // Which units of this paper go in this section?
            const units = paper.units.filter((u) => {
                const cs = unitCurricula(u);
                if (cs.length === 0) {
                    // Old cache / unknown — include only in single-curriculum export
                    return section.only === curriculum;
                }
                return section.only ? cs.includes(section.only) : true;
            });
            if (units.length === 0) continue;

            if (y > H - 120) { doc.addPage(); y = M; }

            doc.setFont("helvetica", "bold");
            doc.setFontSize(13);
            doc.text(paper.paper, M, y);
            y += 6;

            const qTotal = units.reduce((n, u) => n + (u.question_count || 0), 0);
            doc.setFont("helvetica", "normal");
            doc.setFontSize(9);
            doc.setTextColor(110);
            doc.text(`${units.length} units · ${qTotal} questions`, M, y + 6);
            doc.setTextColor(0);
            y += 20;
            hr();

            for (const u of units) {
                if (y > H - 70) { doc.addPage(); y = M; }

                doc.setFont("helvetica", "bold");
                doc.setFontSize(11);
                const titleLines = doc.splitTextToSize(u.title, W - M * 2);
                doc.text(titleLines, M, y);
                y += titleLines.length * 13;

                doc.setFont("helvetica", "normal");
                doc.setFontSize(9);
                doc.setTextColor(90);
                doc.text(codeLabel(u, section.only), M, y);
                y += 12;

                const meta = `${u.question_count} questions · ${u.level}${u.topic ? ` · ${u.topic}` : ""
                    }`;
                doc.text(meta, M, y);
                y += 16;
                doc.setTextColor(0);
            }
            y += 8;
        }
    }

    // ── Footer ──
    const pages = doc.getNumberOfPages();
    const footerTag = curriculum === "all" ? "All Units" : curriculum;
    for (let i = 1; i <= pages; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(140);
        doc.text(`Medrae Nursing · ${footerTag} · page ${i} of ${pages}`, M, H - 20);
    }

    const safeDate = new Date().toISOString().slice(0, 10);
    const safeName = curriculum === "all" ? "All" : curriculum;
    doc.save(`Medrae-${safeName}-units-${safeDate}.pdf`);
}