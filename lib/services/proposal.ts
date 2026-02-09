import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { LeadBriefDraft, QuickEstimate, RoomScenario } from "@/lib/types";
import { splitLines, stripVietnamese } from "@/lib/utils";

function formatVnd(value: number): string {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0
  }).format(value);
}

export async function generateProposalPdfBuffer(input: {
  projectName: string;
  brief: LeadBriefDraft;
  quote: QuickEstimate;
  scenarios: RoomScenario[];
}): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([842, 1191]);
  const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let y = 1140;

  const drawText = (text: string, options?: { bold?: boolean; size?: number; color?: [number, number, number] }) => {
    const font = options?.bold ? helveticaBold : helvetica;
    const size = options?.size ?? 12;
    const color = options?.color ?? [0.2, 0.2, 0.2];
    page.drawText(stripVietnamese(text), {
      x: 56,
      y,
      size,
      font,
      color: rgb(color[0], color[1], color[2])
    });
    y -= size + 8;
  };

  drawText("DE XUAT NOI THAT CA NHAN HOA", { bold: true, size: 22, color: [0.1, 0.33, 0.65] });
  drawText(`Du an: ${input.projectName}`, { size: 14 });
  drawText(`Khach hang: ${input.brief.clientName || "Dang cap nhat"}`);
  drawText(`Dia chi: ${input.brief.projectAddress || "Dang cap nhat"}`);
  drawText(`Dien tich: ${input.brief.areaM2 ?? "Dang cap nhat"} m2`);
  drawText(`Phong cach mong muon: ${input.brief.styleIntent || "Dang cap nhat"}`);

  y -= 12;
  drawText("Tom tat goi de xuat", { bold: true, size: 16, color: [0.05, 0.25, 0.52] });

  drawText(`Goi bao gia: ${input.quote.packageTier.toUpperCase()}`);
  drawText(`Tam tinh: ${formatVnd(input.quote.rangeMin)} - ${formatVnd(input.quote.rangeMax)}`);
  drawText(`Tong muc co so: ${formatVnd(input.quote.subtotal)}`);

  y -= 10;
  drawText("Hang muc loai tru", { bold: true, size: 14 });
  for (const exclusion of input.quote.exclusions) {
    for (const line of splitLines(`- ${exclusion}`, 90)) {
      drawText(line, { size: 11 });
    }
  }

  y -= 10;
  drawText("Phuong an render concept", { bold: true, size: 14 });
  for (const scenario of input.scenarios) {
    drawText(`- ${scenario.roomType}: ${scenario.renderUrls.length} option`, { size: 11 });
  }

  y -= 10;
  drawText("Luu y", { bold: true, size: 14 });
  for (const line of splitLines(input.quote.disclaimerVi, 100)) {
    drawText(line, { size: 11 });
  }

  drawText(`Ngay tao: ${new Date().toLocaleString("vi-VN")}`, { size: 10, color: [0.45, 0.45, 0.45] });

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}
