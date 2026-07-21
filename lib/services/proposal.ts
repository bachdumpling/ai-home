import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import type { LeadBriefDraft, QuickEstimate, RoomScenario } from "@/lib/types";
import { splitLines } from "@/lib/utils";

let cachedRegularFontBytes: Uint8Array | null = null;
let cachedBoldFontBytes: Uint8Array | null = null;

async function getBeVietnamProRegularBytes(): Promise<Uint8Array> {
  if (!cachedRegularFontBytes) {
    const filePath = path.join(
      process.cwd(),
      "node_modules",
      "@fontsource",
      "be-vietnam-pro",
      "files",
      "be-vietnam-pro-vietnamese-400-normal.woff2"
    );
    cachedRegularFontBytes = await readFile(filePath);
  }

  return cachedRegularFontBytes;
}

async function getBeVietnamProBoldBytes(): Promise<Uint8Array> {
  if (!cachedBoldFontBytes) {
    const filePath = path.join(
      process.cwd(),
      "node_modules",
      "@fontsource",
      "be-vietnam-pro",
      "files",
      "be-vietnam-pro-vietnamese-700-normal.woff2"
    );
    cachedBoldFontBytes = await readFile(filePath);
  }

  return cachedBoldFontBytes;
}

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
  pdfDoc.registerFontkit(fontkit);
  const page = pdfDoc.addPage([842, 1191]);
  const regularFont = await pdfDoc.embedFont(await getBeVietnamProRegularBytes());
  const boldFont = await pdfDoc.embedFont(await getBeVietnamProBoldBytes());

  let y = 1140;

  const drawText = (text: string, options?: { bold?: boolean; size?: number; color?: [number, number, number] }) => {
    const font = options?.bold ? boldFont : regularFont;
    const size = options?.size ?? 12;
    const color = options?.color ?? [0.2, 0.2, 0.2];
    page.drawText(text, {
      x: 56,
      y,
      size,
      font,
      color: rgb(color[0], color[1], color[2])
    });
    y -= size + 8;
  };

  drawText("ĐỀ XUẤT NỘI THẤT CÁ NHÂN HÓA", { bold: true, size: 22, color: [0.1, 0.33, 0.65] });
  drawText(`Dự án: ${input.projectName}`, { size: 14 });
  drawText(`Khách hàng: ${input.brief.clientName || "Đang cập nhật"}`);
  drawText(`Địa chỉ: ${input.brief.projectAddress || "Đang cập nhật"}`);
  drawText(`Diện tích: ${input.brief.areaM2 ?? "Đang cập nhật"} m2`);
  drawText(`Phong cách mong muốn: ${input.brief.styleIntent || "Đang cập nhật"}`);

  y -= 12;
  drawText("Tóm tắt gói đề xuất", { bold: true, size: 16, color: [0.05, 0.25, 0.52] });

  drawText(`Gói báo giá: ${input.quote.packageTier.toUpperCase()}`);
  drawText(`Tạm tính: ${formatVnd(input.quote.rangeMin)} - ${formatVnd(input.quote.rangeMax)}`);
  drawText(`Tổng mức cơ sở: ${formatVnd(input.quote.subtotal)}`);

  y -= 10;
  drawText("Hạng mục loại trừ", { bold: true, size: 14 });
  for (const exclusion of input.quote.exclusions) {
    for (const line of splitLines(`- ${exclusion}`, 90)) {
      drawText(line, { size: 11 });
    }
  }

  y -= 10;
  drawText("Phương án render concept", { bold: true, size: 14 });
  for (const scenario of input.scenarios) {
    drawText(`- ${scenario.roomType}: ${scenario.renderUrls.length} option`, { size: 11 });
  }

  y -= 10;
  drawText("Lưu ý", { bold: true, size: 14 });
  for (const line of splitLines(input.quote.disclaimerVi, 100)) {
    drawText(line, { size: 11 });
  }

  drawText(`Ngày tạo: ${new Date().toLocaleString("vi-VN")}`, { size: 10, color: [0.45, 0.45, 0.45] });

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}
