import { NextResponse, type NextRequest } from "next/server";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { requireApiRole } from "@/utils/auth";
import { createAdminClient } from "@/utils/supabase/server";

export const runtime = "nodejs";

const PAGE_WIDTH = 595.28; // A4
const PAGE_HEIGHT = 841.89;
const MARGIN = 44;
const MAX_LINE_WIDTH = PAGE_WIDTH - MARGIN * 2;

function toWinAnsiSafe(value: string): string {
  return value
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "")
    .trim();
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const safe = toWinAnsiSafe(text);
  if (!safe) return [];
  const words = safe.split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

async function fetchAndEmbedImage(pdfDoc: PDFDocument, url: string): Promise<PDFImage | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length < 8) return null;

    // Detect PNG vs JPEG via magic bytes
    const isPng =
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    if (isPng) {
      return await pdfDoc.embedPng(bytes);
    }
    return await pdfDoc.embedJpg(bytes);
  } catch {
    return null;
  }
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const authError = await requireApiRole(["superadmin", "employee"]);
  if (authError) return authError;

  const { id: projectId } = await context.params;
  const statusFilter = new URL(request.url).searchParams.get("status") || "open";

  const supabase = createAdminClient();
  const { data: project, error: projError } = await supabase
    .from("projects")
    .select("id, name, staging_base_url, live_site_url")
    .eq("id", projectId)
    .maybeSingle();

  if (projError || !project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const { data: allPins, error: pinsError } = await supabase
    .from("feedback")
    .select("id,selector,coordinates,comment_text,author,status,priority,url_path,created_at,image_urls,metadata")
    .eq("project_id", projectId)
    .order("created_at", { ascending: true });

  if (pinsError) {
    return NextResponse.json({ error: pinsError.message }, { status: 500 });
  }

  // Keep stable 1-based chronological pin numbers matching the UI & screenshot badges
  const numberedPins = (allPins ?? []).map((p, idx) => ({ ...p, pinNumber: idx + 1 }));
  const pins =
    statusFilter === "open"
      ? numberedPins.filter((p) => p.status === "open")
      : statusFilter === "resolved"
        ? numberedPins.filter((p) => p.status === "resolved")
        : numberedPins;

  const pinIds = (pins ?? []).map((p) => p.id);
  const commentsByPin = new Map<
    string,
    Array<{ body: string; authorType: string; authorName: string | null; createdAt: string }>
  >();

  if (pinIds.length > 0) {
    const { data: comments } = await supabase
      .from("feedback_comments")
      .select("feedback_id,body,author_type,author_name,created_at")
      .in("feedback_id", pinIds)
      .eq("is_internal", false)
      .order("created_at", { ascending: true });

    for (const c of comments ?? []) {
      const list = commentsByPin.get(c.feedback_id) ?? [];
      list.push({
        body: c.body,
        authorType: c.author_type,
        authorName: c.author_name ?? null,
        createdAt: c.created_at,
      });
      commentsByPin.set(c.feedback_id, list);
    }
  }

  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let page: PDFPage = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  const ensureSpace = (needed: number) => {
    if (y - needed < MARGIN) {
      page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      y = PAGE_HEIGHT - MARGIN;
    }
  };

  const drawLines = (
    lines: string[],
    font: PDFFont,
    size: number,
    color = rgb(0.14, 0.16, 0.14),
    lineHeight = size + 4,
    indent = 0,
  ) => {
    for (const line of lines) {
      ensureSpace(lineHeight);
      page.drawText(line, { x: MARGIN + indent, y, size, font, color });
      y -= lineHeight;
    }
  };

  // Document Header
  page.drawText("SUPERCRAFT  |  VISUAL FEEDBACK REPORT", {
    x: MARGIN,
    y,
    size: 9,
    font: fontBold,
    color: rgb(0.38, 0.46, 0.15),
  });
  y -= 22;

  const titleLines = wrapText(project.name || "Website Project", fontBold, 18, MAX_LINE_WIDTH);
  drawLines(titleLines, fontBold, 18, rgb(0.08, 0.09, 0.07), 22);
  y -= 2;

  const siteUrl = project.live_site_url || project.staging_base_url || "";
  const headerMeta = [
    `Exported: ${new Date().toISOString().slice(0, 10)}`,
    `Filter: ${statusFilter.toUpperCase()}`,
    `Pins: ${(pins ?? []).length}`,
  ].join("   |   ");
  drawLines([toWinAnsiSafe(headerMeta)], fontRegular, 9, rgb(0.45, 0.47, 0.43), 13);
  if (siteUrl) {
    drawLines([toWinAnsiSafe(`URL: ${siteUrl}`)], fontRegular, 9, rgb(0.45, 0.47, 0.43), 13);
  }
  y -= 8;

  if (!pins || pins.length === 0) {
    drawLines(["No feedback pins match this filter."], fontRegular, 11, rgb(0.3, 0.3, 0.3), 16);
  }

  for (let idx = 0; idx < (pins ?? []).length; idx++) {
    const pin = pins![idx];
    const meta = (pin.metadata as Record<string, unknown> | null) ?? {};
    const viewport = typeof meta.viewport === "string" ? meta.viewport : "desktop";
    const canonicalWidth =
      typeof meta.canonicalWidth === "number"
        ? meta.canonicalWidth
        : viewport === "mobile"
          ? 390
          : viewport === "tablet"
            ? 768
            : 1400;

    ensureSpace(88);
    y -= 8;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: PAGE_WIDTH - MARGIN, y },
      thickness: 0.75,
      color: rgb(0.84, 0.86, 0.81),
    });
    y -= 16;

    const pinTitle = `#${pin.pinNumber}  |  ${pin.url_path || "/"}  |  ${viewport.toUpperCase()} (${canonicalWidth}px)  |  ${String(pin.status).toUpperCase()}`;
    drawLines(wrapText(pinTitle, fontBold, 10.5, MAX_LINE_WIDTH), fontBold, 10.5, rgb(0.24, 0.32, 0.08), 15);

    const byLine = `By: ${pin.author || "Client"}  (${new Date(pin.created_at).toISOString().slice(0, 10)})`;
    drawLines([toWinAnsiSafe(byLine)], fontRegular, 8.5, rgb(0.45, 0.47, 0.43), 12);
    y -= 2;

    const commentLines = wrapText(pin.comment_text || "", fontRegular, 10.5, MAX_LINE_WIDTH);
    drawLines(commentLines, fontRegular, 10.5, rgb(0.1, 0.11, 0.1), 15);
    y -= 4;

    // Replies
    const replies = commentsByPin.get(pin.id) ?? [];
    for (const r of replies) {
      const label = r.authorName || (r.authorType === "agency" ? "Supercraft Team" : "Client");
      const replyLines = wrapText(`Reply (${label}): ${r.body}`, fontRegular, 9.5, MAX_LINE_WIDTH - 14);
      drawLines(replyLines, fontRegular, 9.5, rgb(0.32, 0.34, 0.31), 13, 12);
    }

    // Technical / Elementor hint for Claude
    const wpPostId = meta.wpPostId;
    const elementStack = Array.isArray(meta.elementStack) ? meta.elementStack : [];
    const elIds = elementStack
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const rec = item as { elementorId?: string; widgetType?: string };
        if (!rec.elementorId) return null;
        return rec.widgetType ? `${rec.elementorId} (${rec.widgetType})` : rec.elementorId;
      })
      .filter(Boolean);

    if (wpPostId || elIds.length > 0 || pin.selector) {
      const techParts = [];
      if (wpPostId) techParts.push(`WP Post ID: ${wpPostId}`);
      if (elIds.length > 0) techParts.push(`Elementor Stack: ${elIds.join(" > ")}`);
      else if (pin.selector) techParts.push(`Selector: ${pin.selector}`);
      drawLines(
        wrapText(techParts.join("  |  "), fontRegular, 8.5, MAX_LINE_WIDTH),
        fontRegular,
        8.5,
        rgb(0.42, 0.44, 0.4),
        12,
      );
    }

    // Embedded screenshots (annotated pin crop + any uploaded attachments)
    const imageUrls: string[] = [];
    if (typeof meta.pinScreenshotUrl === "string" && meta.pinScreenshotUrl) {
      imageUrls.push(meta.pinScreenshotUrl);
    }
    if (Array.isArray(pin.image_urls)) {
      for (const u of pin.image_urls) {
        if (typeof u === "string" && u && !imageUrls.includes(u)) {
          imageUrls.push(u);
        }
      }
    }

    for (const imgUrl of imageUrls) {
      const embedded = await fetchAndEmbedImage(pdfDoc, imgUrl);
      if (!embedded) continue;

      const dims = embedded.scale(1);
      const maxImgW = MAX_LINE_WIDTH;
      const maxImgH = 260;
      const ratio = Math.min(1, maxImgW / dims.width, maxImgH / dims.height);
      const drawW = dims.width * ratio;
      const drawH = dims.height * ratio;

      ensureSpace(drawH + 14);
      y -= drawH + 4;
      page.drawImage(embedded, {
        x: MARGIN,
        y,
        width: drawW,
        height: drawH,
      });
      y -= 10;
    }
  }

  const pdfBytes = await pdfDoc.save();
  const safeFile = (project.name || "project").replace(/[\\/:*?"<>|]+/g, "-");

  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${safeFile} - Visual Feedback.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
