// src/workbench/exports/pdf.ts
// Lazy-loaded by Reports.tsx — this is the only file that pulls
// jspdf. Keep it isolated so the dashboard never pays for it.
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

export type PdfSection =
    | { kind: "heading"; text: string }
    | { kind: "paragraph"; text: string }
    | { kind: "spacer"; height?: number }
    | { kind: "table"; head: string[]; rows: (string | number)[][]; caption?: string }
    | { kind: "keyvalue"; pairs: [string, string][] };

export type PdfDoc = {
    title: string;
    subtitle?: string;
    userName: string;
    userTitle?: string;
    sections: PdfSection[];
    generatedAt?: Date;
};

const BRAND = {
    red: [255, 31, 31] as [number, number, number],
    dark: [13, 17, 23] as [number, number, number],
    gray: [100, 116, 139] as [number, number, number],
    light: [241, 245, 249] as [number, number, number],
};

const MARGIN = 16;
const HEADER_H = 22;

export function buildPdf(doc: PdfDoc): jsPDF {
    const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const contentWidth = pageWidth - MARGIN * 2;

    let cursorY = MARGIN + HEADER_H;

    // ── Header (only on page 1) ─────────────────────────────────
    pdf.setFillColor(...BRAND.dark);
    pdf.rect(0, 0, pageWidth, HEADER_H, "F");
    pdf.setFillColor(...BRAND.red);
    pdf.rect(0, 0, 4, HEADER_H, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(13);
    pdf.text("MEDRAE", MARGIN, 9);
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.text("WORKBENCH", MARGIN + 32, 9);
    pdf.setFontSize(8);
    pdf.text(doc.title, pageWidth - MARGIN, 9, { align: "right" });
    pdf.setFontSize(7);
    pdf.text(
        (doc.generatedAt ?? new Date()).toLocaleString(),
        pageWidth - MARGIN,
        14,
        { align: "right" },
    );

    // ── Identity block ───────────────────────────────────────────
    pdf.setTextColor(...BRAND.dark);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(18);
    pdf.text(doc.userName, MARGIN, cursorY + 6);
    if (doc.userTitle) {
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(10);
        pdf.setTextColor(...BRAND.gray);
        pdf.text(doc.userTitle, MARGIN, cursorY + 11);
    }
    cursorY += 18;

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.setTextColor(...BRAND.dark);
    pdf.text(doc.title, MARGIN, cursorY);
    cursorY += 5;
    if (doc.subtitle) {
        pdf.setFontSize(9);
        pdf.setTextColor(...BRAND.gray);
        pdf.text(doc.subtitle, MARGIN, cursorY);
        cursorY += 5;
    }
    cursorY += 3;

    // ── Sections ────────────────────────────────────────────────
    const ensureSpace = (h: number) => {
        if (cursorY + h > pageHeight - MARGIN - 8) {
            pdf.addPage();
            cursorY = MARGIN;
        }
    };

    for (const section of doc.sections) {
        if (section.kind === "heading") {
            ensureSpace(12);
            cursorY += 4;
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(12);
            pdf.setTextColor(...BRAND.dark);
            pdf.text(section.text, MARGIN, cursorY);
            cursorY += 1;
            pdf.setDrawColor(...BRAND.red);
            pdf.setLineWidth(0.5);
            pdf.line(MARGIN, cursorY + 1, MARGIN + 24, cursorY + 1);
            cursorY += 6;
        } else if (section.kind === "paragraph") {
            pdf.setFont("helvetica", "normal");
            pdf.setFontSize(9);
            pdf.setTextColor(...BRAND.dark);
            const lines = pdf.splitTextToSize(section.text, contentWidth);
            for (const line of lines) {
                ensureSpace(5);
                pdf.text(line, MARGIN, cursorY);
                cursorY += 4.5;
            }
            cursorY += 2;
        } else if (section.kind === "spacer") {
            cursorY += section.height ?? 4;
        } else if (section.kind === "keyvalue") {
            autoTable(pdf, {
                startY: cursorY,
                margin: { left: MARGIN, right: MARGIN },
                theme: "plain",
                styles: { fontSize: 9, cellPadding: 1.5 },
                columnStyles: {
                    0: { cellWidth: 50, textColor: BRAND.gray },
                    1: { cellWidth: contentWidth - 50 },
                },
                body: section.pairs,
            });
            cursorY = (pdf as any).lastAutoTable.finalY + 4;
        } else if (section.kind === "table") {
            if (section.caption) {
                ensureSpace(6);
                pdf.setFont("helvetica", "bold");
                pdf.setFontSize(9);
                pdf.text(section.caption, MARGIN, cursorY);
                cursorY += 3;
            }
            autoTable(pdf, {
                startY: cursorY,
                margin: { left: MARGIN, right: MARGIN },
                theme: "striped",
                headStyles: {
                    fillColor: BRAND.dark,
                    textColor: [255, 255, 255],
                    fontSize: 8,
                    fontStyle: "bold",
                },
                bodyStyles: {
                    fontSize: 8,
                    cellPadding: 1.8,
                },
                alternateRowStyles: { fillColor: BRAND.light },
                head: [section.head],
                body: section.rows.length > 0 ? section.rows : [["—", ...Array(section.head.length - 1).fill("")]],
            });
            cursorY = (pdf as any).lastAutoTable.finalY + 6;
        }
    }

    // ── Footer on every page ────────────────────────────────────
    const pageCount = pdf.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
        pdf.setPage(i);
        pdf.setDrawColor(220, 220, 220);
        pdf.setLineWidth(0.2);
        pdf.line(MARGIN, pageHeight - 12, pageWidth - MARGIN, pageHeight - 12);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(7);
        pdf.setTextColor(...BRAND.gray);
        pdf.text(
            "Generated by Medrae Workbench · Self-recorded data, not official verification",
            MARGIN,
            pageHeight - 8,
        );
        pdf.text(
            `Page ${i} of ${pageCount}`,
            pageWidth - MARGIN,
            pageHeight - 8,
            { align: "right" },
        );
    }

    return pdf;
}

export function downloadPdf(pdf: jsPDF, filename: string): void {
    pdf.save(filename);
}

export const fmtDate = (ms: number | null | undefined): string =>
    ms ? new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—";

export const fmtHours = (n: number): string =>
    Number.isFinite(n) ? `${n.toFixed(1)}h` : "0h";