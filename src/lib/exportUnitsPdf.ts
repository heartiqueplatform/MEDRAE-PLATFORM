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
            y += logoSize + 24;   // was +10 — gives the 22pt text room below the logo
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
    y += 22;

    // Subtitle line
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text(`${curriculum} Unit List`, W / 2, y, { align: "center" });
    y += 16;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`Generated ${new Date().toLocaleString()}`, W / 2, y, { align: "center" });
    doc.setTextColor(0);
    y += 20;

    const totalUnits = papers.reduce((n, p) => n + p.units.length, 0);
    doc.setFontSize(11);
    doc.text(`${totalUnits} units across ${papers.length} sections`, W / 2, y, { align: "center" });
    y += 18;

    const line = () => {
        doc.setDrawColor(220);
        doc.line(M, y, W - M, y);
        y += 14;
    };
    line();

    // ── Sections (unchanged body from before) ──
    for (const paper of papers) {
        if (paper.units.length === 0) continue;
        if (y > H - 120) { doc.addPage(); y = M; }

        doc.setFont("helvetica", "bold");
        doc.setFontSize(13);
        doc.text(paper.paper, M, y);
        y += 6;
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(110);
        doc.text(`${paper.units.length} units · ${paper.total_questions} questions`, M, y + 6);
        doc.setTextColor(0);
        y += 20;
        line();

        for (const u of paper.units) {
            const shared = (u.curricula_count ?? 1) >= 2;
            const codeLine = shared ? `${u.code}  ·  BSN + KRCHN` : u.code;
            if (y > H - 70) { doc.addPage(); y = M; }

            doc.setFont("helvetica", "bold");
            doc.setFontSize(11);
            const titleLines = doc.splitTextToSize(u.title, W - M * 2);
            doc.text(titleLines, M, y);
            y += titleLines.length * 13;

            doc.setFont("helvetica", "normal");
            doc.setFontSize(9);
            doc.setTextColor(90);
            doc.text(codeLine, M, y);
            y += 12;

            const meta = `${u.question_count} questions · ${u.level}${u.topic ? ` · ${u.topic}` : ""}`;
            doc.text(meta, M, y);
            y += 16;
            doc.setTextColor(0);
        }
        y += 8;
    }

    // Footer
    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(140);
        doc.text(`Medrae Nursing · ${curriculum} · page ${i} of ${pages}`, M, H - 20);
    }

    const safeDate = new Date().toISOString().slice(0, 10);
    doc.save(`Medrae-${curriculum}-units-${safeDate}.pdf`);
}