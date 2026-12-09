import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { INDUSTRIES, WEBSITE_REFERENCES } from "@/app/onboarding/data/references";
import type { OnboardingData } from "@/app/onboarding/types";

const PAGE_WIDTH = 595.28; // A4
const PAGE_HEIGHT = 841.89;
const MARGIN = 48;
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

export async function generateOnboardingPdf(
  data: Partial<OnboardingData>,
  options: { projectId?: string | null; submissionId?: string | null } = {},
): Promise<Uint8Array> {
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

  const drawTextLines = (
    lines: string[],
    font: PDFFont,
    size: number,
    color = rgb(0.14, 0.16, 0.14),
    lineHeight = size + 5,
    indent = 0,
  ) => {
    for (const line of lines) {
      ensureSpace(lineHeight);
      page.drawText(line, { x: MARGIN + indent, y, size, font, color });
      y -= lineHeight;
    }
  };

  const drawSection = (title: string) => {
    ensureSpace(32);
    y -= 10;
    page.drawText(toWinAnsiSafe(title.toUpperCase()), {
      x: MARGIN,
      y,
      size: 9,
      font: fontBold,
      color: rgb(0.38, 0.46, 0.15),
    });
    y -= 6;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: PAGE_WIDTH - MARGIN, y },
      thickness: 0.75,
      color: rgb(0.85, 0.87, 0.82),
    });
    y -= 14;
  };

  const drawField = (label: string, value: string | null | undefined) => {
    const clean = value ? toWinAnsiSafe(value) : "";
    if (!clean) return;
    ensureSpace(28);
    page.drawText(toWinAnsiSafe(`${label}:`), {
      x: MARGIN,
      y,
      size: 10,
      font: fontBold,
      color: rgb(0.25, 0.27, 0.24),
    });
    y -= 14;
    const lines = wrapText(clean, fontRegular, 10, MAX_LINE_WIDTH - 8);
    drawTextLines(lines, fontRegular, 10, rgb(0.15, 0.16, 0.14), 14, 8);
    y -= 4;
  };

  // Header
  const companyName = toWinAnsiSafe(data.companyName || "Untitled Business");
  page.drawText("SUPERCRAFT  |  SPRINT ONBOARDING BRIEF", {
    x: MARGIN,
    y,
    size: 9,
    font: fontBold,
    color: rgb(0.38, 0.46, 0.15),
  });
  y -= 24;

  const titleLines = wrapText(companyName, fontBold, 20, MAX_LINE_WIDTH);
  drawTextLines(titleLines, fontBold, 20, rgb(0.08, 0.09, 0.07), 24);
  y -= 4;

  const metaParts = [`Submitted: ${new Date().toISOString().slice(0, 10)}`, "Label: Sprint"];
  if (options.projectId) metaParts.push(`Project ID: ${options.projectId}`);
  if (options.submissionId) metaParts.push(`Submission: ${options.submissionId}`);
  drawTextLines(
    [toWinAnsiSafe(metaParts.join("   |   "))],
    fontRegular,
    9,
    rgb(0.45, 0.47, 0.43),
    14,
  );
  y -= 8;

  // 1. Business & Industry
  drawSection("Business & Industry");
  const industryLabel =
    INDUSTRIES.find((i) => i.id === data.industry)?.label || data.industry || "";
  const fullIndustry = [industryLabel, data.industryDetails?.trim()].filter(Boolean).join(" - ");
  drawField("Industry", fullIndustry || "Not specified");
  drawField("Business Summary", data.businessSummary || "Not provided");
  drawField(
    "Existing Online Presence",
    data.hasOnlinePresence === null || data.hasOnlinePresence === undefined
      ? "Not specified"
      : data.hasOnlinePresence
        ? "Yes"
        : "No",
  );
  drawField("Website URL", data.websiteUrl);
  const websiteIssues = [
    ...(data.websitePainPoints ?? []),
    ...(data.websiteFeedback?.trim() ? [data.websiteFeedback.trim()] : []),
  ];
  if (websiteIssues.length > 0) {
    drawField("Current Website Issues", websiteIssues.join(" · "));
  }
  drawField("Social Links", data.socialLinks);

  // 2. Brand Materials
  drawSection("Brand Materials");
  drawField("Materials / Drive Link", data.materialsLink);
  if (data.uploadedFiles?.length) {
    drawField(
      "Uploaded Files",
      data.uploadedFiles.map((f) => `${f.name} (${Math.round(f.size / 1024)} KB)`).join(", "),
    );
  }
  drawField("Logo Link", data.logoLink);
  if (data.logoFiles?.length) {
    drawField(
      "Hi-Res Logo Files",
      data.logoFiles.map((f) => `${f.name} (${Math.round(f.size / 1024)} KB)`).join(", "),
    );
  }

  // 3. Scope, Domain & Integrations
  drawSection("Website Scope & Domain");
  drawField("Website Type", data.websiteType || "Not specified");
  drawField("Primary Goal", data.primaryGoal || "Not specified");
  if (data.ownsDomain === true) {
    drawField("Domain Status", `Owns domain: ${data.existingDomain || "Yes"}`);
  } else if (data.ownsDomain === false) {
    const choices = (data.domainChoices ?? []).map((c) => c.trim()).filter(Boolean);
    drawField(
      "Domain Preferences",
      choices.length ? choices.join(", ") : data.suggestDomain ? "Requested suggestions" : "None",
    );
  }
  if (data.integrations?.length) {
    drawField("Requested Integrations", data.integrations.join(", "));
  }

  // 4. Design Direction & Vibe
  drawSection("Design Direction & Vibe");
  if (data.vibeSliders) {
    drawField(
      "Vibe Sliders (0-100)",
      `Classic -> Modern: ${data.vibeSliders.classicToModern}   |   Playful -> Formal: ${data.vibeSliders.playfulToFormal}   |   Minimal -> Rich: ${data.vibeSliders.minimalToRich}`,
    );
  }

  const likedRefLines: string[] = [];
  const handledIds = new Set<string>();

  for (const ref of data.likedReferences ?? []) {
    if (!ref?.id) continue;
    handledIds.add(ref.id);
    const meta = [ref.source, ref.sourceUrl].filter(Boolean).join(" | ");
    likedRefLines.push(meta ? `- ${ref.title} (${meta})` : `- ${ref.title}`);
  }

  for (const id of data.likedReferenceIds ?? []) {
    if (handledIds.has(id)) continue;
    const found = WEBSITE_REFERENCES.find((r) => r.id === id);
    if (found) {
      likedRefLines.push(`- ${found.title} (${found.subtitle}) [${found.tags.join(", ")}]`);
    }
  }

  if (likedRefLines.length > 0) {
    ensureSpace(24);
    page.drawText("Selected Design References:", {
      x: MARGIN,
      y,
      size: 10,
      font: fontBold,
      color: rgb(0.25, 0.27, 0.24),
    });
    y -= 15;

    for (const line of likedRefLines) {
      const wrapped = wrapText(line, fontRegular, 10, MAX_LINE_WIDTH - 8);
      drawTextLines(wrapped, fontRegular, 10, rgb(0.15, 0.16, 0.14), 14, 8);
      y -= 2;
    }
    y -= 4;
  } else {
    drawField("Selected Design References", "None selected");
  }

  if (data.referenceLinks?.length) {
    ensureSpace(24);
    page.drawText("Client-Provided Reference Links:", {
      x: MARGIN,
      y,
      size: 10,
      font: fontBold,
      color: rgb(0.25, 0.27, 0.24),
    });
    y -= 15;
    for (const item of data.referenceLinks) {
      const line = item.note?.trim() ? `- ${item.url} — ${item.note.trim()}` : `- ${item.url}`;
      const wrapped = wrapText(line, fontRegular, 10, MAX_LINE_WIDTH - 8);
      drawTextLines(wrapped, fontRegular, 10, rgb(0.15, 0.16, 0.14), 14, 8);
      y -= 2;
    }
    y -= 4;
  }

  // 5. Contact
  drawSection("Contact");
  drawField("Preferred Contact Channel", data.contactChannel || "Not specified");

  return pdfDoc.save();
}
