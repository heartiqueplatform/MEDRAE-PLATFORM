// src/components/simulation/pdf/generatePDF.ts
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { ProfileRow, SimulationPaper, SimulationQuestion } from "../types";

export type GeneratePDFArgs = {
    profile: ProfileRow | null;
    paper: SimulationPaper | null;
    questions: SimulationQuestion[];
    answers: Record<string, string>;
};

export async function generatePDF({
    profile,
    paper,
    questions,
    answers,
}: GeneratePDFArgs): Promise<void> {
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    const brandBlue: [number, number, number] = [37, 99, 235];
    const brandRed: [number, number, number] = [220, 38, 38];
    const slateDark: [number, number, number] = [15, 23, 42];
    const slateMid: [number, number, number] = [100, 116, 139];
    const slateLight: [number, number, number] = [241, 245, 249];
    const greenAccent: [number, number, number] = [22, 163, 74];

    const receiptNumber = "MED-" + Date.now();
    const generatedAt = new Date().toLocaleString();

    const correctCount = questions.reduce((count, q) => {
        return answers[q.id] === q.correct_answer ? count + 1 : count;
    }, 0);
    const percentageScore =
        questions.length > 0
            ? ((correctCount / questions.length) * 100).toFixed(2)
            : "0.00";

    const profileData = profile || {};

    // Header
    doc.setFillColor(...brandBlue);
    doc.rect(0, 0, pageWidth, 32, "F");

    try {
        doc.addImage("/pwa-512x512.png", "PNG", 14, 9, 14, 14);
    } catch (e) {
        console.warn("Logo not embedded in PDF:", e);
    }

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text("MEDRAE", 32, 17);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text("Kenya Nursing Platform", 32, 23);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text(`Receipt No: ${receiptNumber}`, pageWidth - 14, 15, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(`Generated: ${generatedAt}`, pageWidth - 14, 21, { align: "right" });

    // Title block
    doc.setFontSize(22);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...brandRed);
    const medraeWidth = doc.getTextWidth("Medrae ");
    doc.setTextColor(...slateDark);
    const nursingWidth = doc.getTextWidth("Nursing");
    const totalTitleWidth = medraeWidth + nursingWidth;
    const titleStartX = (pageWidth - totalTitleWidth) / 2;
    const titleY = 46;

    doc.setTextColor(...brandRed);
    doc.text("Medrae ", titleStartX, titleY);
    doc.setTextColor(...slateDark);
    doc.text("Nursing", titleStartX + medraeWidth, titleY);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(...slateMid);
    doc.text("Proctorium Revision Results", pageWidth / 2, titleY + 6, {
        align: "center",
    });

    doc.setDrawColor(...slateLight);
    doc.setLineWidth(0.5);
    doc.line(20, titleY + 10, pageWidth - 20, titleY + 10);

    autoTable(doc, {
        startY: titleY + 16,
        theme: "plain",
        margin: { left: 20, right: 20 },
        styles: {
            font: "helvetica",
            fontSize: 9,
            cellPadding: 2.2,
            textColor: slateDark,
            lineColor: [255, 255, 255],
            lineWidth: 0,
        },
        columnStyles: {
            0: { cellWidth: 38, textColor: slateMid, fontStyle: "bold" },
            1: { cellWidth: "auto" },
        },
        body: [
            ["Candidate Name", profileData?.name || "N/A"],
            ["Email", profileData?.email || "N/A"],
            ["Institution", profileData?.institution || "N/A"],
            ["Course", profileData?.course || "N/A"],
            ["County", profileData?.county || "N/A"],
            ["Phone", profileData?.phone || "N/A"],
            ["Subscription", profileData?.subscription || "N/A"],
            ["Role", profileData?.role || "N/A"],
        ],
    });

    // @ts-ignore — autoTable attaches lastAutoTable
    let afterInfoY = (doc as any).lastAutoTable?.finalY || titleY + 60;
    afterInfoY += 6;

    const cardX = 20;
    const cardW = pageWidth - 40;
    const cardH = 26;

    doc.setFillColor(248, 250, 252);
    doc.roundedRect(cardX, afterInfoY, cardW, cardH, 2, 2, "F");
    doc.setFillColor(...brandBlue);
    doc.rect(cardX, afterInfoY, 2.5, cardH, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...slateMid);
    doc.text("PAPER", cardX + 8, afterInfoY + 7);
    doc.text("SCORE", cardX + 8, afterInfoY + 15);
    doc.text("PERCENTAGE", cardX + 8, afterInfoY + 22);

    doc.setFontSize(9);
    doc.setTextColor(...slateDark);
    doc.text(`${paper?.title || "N/A"}`, cardX + 40, afterInfoY + 7);
    doc.text(`${correctCount} / ${questions.length}`, cardX + 40, afterInfoY + 15);

    const pctColor =
        parseFloat(percentageScore) >= 50 ? greenAccent : brandRed;
    doc.setFillColor(...pctColor);
    doc.roundedRect(cardX + cardW - 38, afterInfoY + 6, 30, 14, 2, 2, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text(`${percentageScore}%`, cardX + cardW - 23, afterInfoY + 15, {
        align: "center",
    });

    let yPos = afterInfoY + cardH + 8;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...slateDark);
    doc.text("Personalized Study Advisory", 20, yPos);
    yPos += 2;
    doc.setDrawColor(...slateLight);
    doc.setLineWidth(0.4);
    doc.line(20, yPos, pageWidth - 20, yPos);
    yPos += 6;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...slateDark);

    const advisoryText = `Dear Student,

These results are for your personal review and learning. To maximize your nursing exam preparation and improve clinical knowledge, consider the following tips:

• Review your answers carefully - Cross-check with your lecture notes, textbooks, and clinical guidelines.
• Identify weak areas - Focus on topics where mistakes were made or answers were skipped.
• Practice consistently - Regular self-testing improves retention and builds confidence for real exams.
• Use active recall & spaced repetition - Quiz yourself repeatedly over intervals to reinforce learning.
• Simulate exam conditions - Practice under timed conditions to improve time management skills.
• Seek clarification - Ask peers, instructors, or online resources when uncertain about a topic.
• Apply clinical reasoning - Relate theoretical knowledge to real patient scenarios for deeper understanding.
• Take care of yourself - Rest, hydrate, and maintain focus; a healthy mind improves performance.
• Join study groups - Collaborate with classmates to discuss cases and share insights.
• Review NCK/NCLEX-style questions - Familiarize yourself with exam formats and tricky scenarios.

For more detailed resources, practice questions, and interactive learning call us at 0704473503.

Keep striving - each step you take strengthens your nursing expertise and prepares you for success!`;

    const splitAdvisory = doc.splitTextToSize(advisoryText, pageWidth - 40);
    const lineHeight = 4.6;
    for (let i = 0; i < splitAdvisory.length; i++) {
        if (yPos > pageHeight - 25) {
            doc.addPage();
            doc.setFillColor(...brandBlue);
            doc.rect(0, 0, pageWidth, 8, "F");
            yPos = 20;
        }
        doc.text(splitAdvisory[i], 20, yPos);
        yPos += lineHeight;
    }

    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setDrawColor(...slateLight);
        doc.setLineWidth(0.4);
        doc.line(20, pageHeight - 16, pageWidth - 20, pageHeight - 16);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.setTextColor(...brandRed);
        doc.text("Medrae", 20, pageHeight - 10);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(...slateDark);
        doc.text(" Nursing", 20 + doc.getTextWidth("Medrae"), pageHeight - 10);
        doc.setTextColor(...slateMid);
        doc.setFontSize(8);
        doc.text(`Page ${i} of ${pageCount}`, pageWidth - 20, pageHeight - 10, {
            align: "right",
        });
        doc.text("medrae.vercel.app", pageWidth / 2, pageHeight - 10, {
            align: "center",
        });
    }

    doc.save("Medrae_Nursing_Revision_Proctorium.pdf");
}