"use client";

import { useState } from "react";
import type { RefObject } from "react";
import { FileDown, Loader2 } from "lucide-react";

interface PdfExportButtonProps {
  /** Ref to the DOM node containing the gap dashboard + roadmap to capture. */
  reportRef: RefObject<HTMLElement | null>;
  /** Target role title, used in the cover page and the file name. */
  roleTitle: string;
  className?: string;
}

type Status = "idle" | "generating" | "error";

const BRAND = {
  base: hexToRgb("#0B0F17"),
  border: hexToRgb("#1E293B"),
  cyan: hexToRgb("#06B6D4"),
  indigo: hexToRgb("#6366F1"),
  slate200: hexToRgb("#E2E8F0"),
  slate400: hexToRgb("#94A3B8"),
};

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  const r = parseInt(value.substring(0, 2), 16);
  const g = parseInt(value.substring(2, 4), 16);
  const b = parseInt(value.substring(4, 6), 16);
  return [r, g, b];
}

function slugify(value: string): string {
  return value
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function buildFileName(roleTitle: string): string {
  const rolePart = slugify(roleTitle) || "Role";
  const datePart = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  return `CareerCopilot_Roadmap_${rolePart}_${datePart}.pdf`;
}

export default function PdfExportButton({
  reportRef,
  roleTitle,
  className = "",
}: PdfExportButtonProps) {
  const [status, setStatus] = useState<Status>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleExport() {
    const node = reportRef.current;
    if (!node) return;

    setStatus("generating");
    setErrorMessage(null);

    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import("html2canvas"),
        import("jspdf"),
      ]);

      const canvas = await html2canvas(node, {
        backgroundColor: "#0B0F17",
        scale: 2, // high-res capture
        useCORS: true,
        ignoreElements: (el) => el.classList.contains("pdf-hide"),
      });

      const pdf = new jsPDF("p", "pt", "a4");
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();

      drawCoverPage(pdf, { roleTitle, pageWidth, pageHeight });

      const imgData = canvas.toDataURL("image/png", 1.0);
      const imgWidth = pageWidth;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;

      let heightLeft = imgHeight;
      let position = 0;

      pdf.addPage();
      paintPageBackground(pdf, pageWidth, pageHeight);
      pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;

      while (heightLeft > 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        paintPageBackground(pdf, pageWidth, pageHeight);
        pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      pdf.save(buildFileName(roleTitle));
      setStatus("idle");
    } catch {
      setStatus("error");
      setErrorMessage("Couldn't generate the PDF. Please try again.");
    }
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      <button
        type="button"
        onClick={handleExport}
        disabled={status === "generating"}
        className={`flex items-center gap-2 rounded-lg border border-[#1E293B] bg-[#111827] px-3.5 py-2 text-sm font-medium text-slate-300 transition-colors hover:border-cyan-400/50 hover:text-cyan-300 disabled:cursor-not-allowed disabled:opacity-70 ${className}`}
      >
        {status === "generating" ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Generating Career Report PDF...
          </>
        ) : (
          <>
            <FileDown className="h-4 w-4" />
            📄 Download PDF Report
          </>
        )}
      </button>

      {status === "error" && errorMessage && (
        <p className="text-xs text-rose-300">{errorMessage}</p>
      )}
    </div>
  );
}

function paintPageBackground(
  pdf: import("jspdf").jsPDF,
  pageWidth: number,
  pageHeight: number
) {
  pdf.setFillColor(...BRAND.base);
  pdf.rect(0, 0, pageWidth, pageHeight, "F");
}

function drawCoverPage(
  pdf: import("jspdf").jsPDF,
  {
    roleTitle,
    pageWidth,
    pageHeight,
  }: { roleTitle: string; pageWidth: number; pageHeight: number }
) {
  paintPageBackground(pdf, pageWidth, pageHeight);

  const centerX = pageWidth / 2;
  const midY = pageHeight / 2;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.setTextColor(...BRAND.cyan);
  pdf.text("CareerCopilot AI", centerX, midY - 90, { align: "center" });

  pdf.setDrawColor(...BRAND.indigo);
  pdf.setLineWidth(1.5);
  pdf.line(centerX - 60, midY - 74, centerX + 60, midY - 74);

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(26);
  pdf.setTextColor(...BRAND.slate200);
  pdf.text("Placement Readiness Report", centerX, midY - 30, { align: "center" });

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(16);
  pdf.setTextColor(...BRAND.indigo);
  pdf.text(`Target Role: ${roleTitle}`, centerX, midY + 6, { align: "center" });

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.setTextColor(...BRAND.slate400);
  const dateLabel = new Date().toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  pdf.text(`Generated on ${dateLabel}`, centerX, midY + 30, { align: "center" });

  pdf.setDrawColor(...BRAND.border);
  pdf.setLineWidth(0.75);
  pdf.line(40, pageHeight - 50, pageWidth - 40, pageHeight - 50);
  pdf.setFontSize(9);
  pdf.setTextColor(...BRAND.slate400);
  pdf.text(
    "Gap analysis and roadmap follow on the next pages.",
    centerX,
    pageHeight - 34,
    { align: "center" }
  );
}
