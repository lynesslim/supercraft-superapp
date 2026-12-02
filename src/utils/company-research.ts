import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { getGoogleDriveAccessToken, uploadFileToDrive } from "@/utils/google-drive";
import { createAdminClient } from "@/utils/supabase/server";

const PAGE_WIDTH = 595.28; // A4
const PAGE_HEIGHT = 841.89;
const MARGIN = 46;
const MAX_LINE_WIDTH = PAGE_WIDTH - MARGIN * 2;

export interface CompanyResearchInput {
  companyName: string;
  industry: string | null;
  websiteUrl?: string;
  socialLinks?: string;
  businessSummary?: string;
  websiteType?: string;
  primaryGoal?: string;
}

function toWinAnsiSafe(value: string): string {
  return value
    .replace(/[•▪◦]/g, "-")
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, "...")
    .replace(/[\r\t]+/g, " ")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "")
    .trim();
}

function stripMarkdownInline(value: string): string {
  return value
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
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

export async function generateCompanyResearchMarkdown(
  input: CompanyResearchInput,
): Promise<string | null> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;

  const sourcesList = [
    input.websiteUrl?.trim() ? `Website: ${input.websiteUrl.trim()}` : null,
    input.socialLinks?.trim() ? `Socials: ${input.socialLinks.trim()}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const prompt = [
    `You are a senior brand & web strategist at Supercraft preparing a concise 2-page Company Research Dossier for our web design team.`,
    `Use web search to thoroughly research the company below using their website and/or social profiles. Do not invent facts — if something is not publicly available, note it briefly and infer practical web strategy recommendations.`,
    ``,
    `Company Name: ${input.companyName}`,
    input.industry ? `Industry: ${input.industry}` : null,
    sourcesList || null,
    input.businessSummary?.trim() ? `Client Summary: ${input.businessSummary.trim()}` : null,
    input.websiteType ? `Website Type: ${input.websiteType}` : null,
    input.primaryGoal ? `Primary Goal: ${input.primaryGoal}` : null,
    ``,
    `Write approximately 650-900 words (designed to fit cleanly across 2 A4 pages) using EXACTLY these 6 markdown headings:`,
    `## 1. Executive Overview`,
    `## 2. Target Audience & Ideal Customer`,
    `## 3. Core Products & Services`,
    `## 4. Brand Positioning, Tone & Differentiators`,
    `## 5. Locations, Proof & Public Presence`,
    `## 6. Recommended Website Direction & Hero Messaging`,
    ``,
    `Keep paragraphs crisp and use concise "- " bullet points for services, differentiators, and website recommendations. Do not include a top title or preamble.`,
  ]
    .filter((line) => line !== null)
    .join("\n");

  const res = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    signal: AbortSignal.timeout(55000),
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o",
      tools: [{ type: "web_search_preview" }],
      input: prompt,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`OpenAI Responses API failed (${res.status}): ${errText.slice(0, 240)}`);
  }

  const json = (await res.json()) as {
    output?: Array<{
      type?: string;
      content?: Array<{ type?: string; text?: string }>;
    }>;
  };

  const markdown = (json.output ?? [])
    .filter((o) => o.type === "message")
    .flatMap((o) => o.content ?? [])
    .filter((c) => c.type === "output_text" && typeof c.text === "string")
    .map((c) => c.text!.trim())
    .join("\n\n")
    .trim();

  return markdown || null;
}

export async function renderCompanyResearchPdf(
  input: CompanyResearchInput,
  markdown: string,
): Promise<Buffer> {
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
    lineHeight = size + 4.5,
    indent = 0,
  ) => {
    for (const line of lines) {
      ensureSpace(lineHeight);
      page.drawText(line, { x: MARGIN + indent, y, size, font, color });
      y -= lineHeight;
    }
  };

  // Header
  page.drawText("SUPERCRAFT  |  AI COMPANY RESEARCH DOSSIER", {
    x: MARGIN,
    y,
    size: 9,
    font: fontBold,
    color: rgb(0.38, 0.46, 0.15),
  });
  y -= 22;

  const titleLines = wrapText(input.companyName || "Company Research", fontBold, 19, MAX_LINE_WIDTH);
  drawLines(titleLines, fontBold, 19, rgb(0.08, 0.09, 0.07), 23);
  y -= 2;

  const metaParts = [
    `Generated: ${new Date().toISOString().slice(0, 10)}`,
    input.industry ? `Industry: ${input.industry}` : null,
  ].filter(Boolean);
  drawLines([toWinAnsiSafe(metaParts.join("   |   "))], fontRegular, 8.8, rgb(0.45, 0.47, 0.43), 13);

  const sourceParts = [
    input.websiteUrl?.trim() ? `Website: ${input.websiteUrl.trim()}` : null,
    input.socialLinks?.trim() ? `Socials: ${input.socialLinks.trim()}` : null,
  ].filter(Boolean);
  if (sourceParts.length > 0) {
    drawLines(
      wrapText(sourceParts.join("   |   "), fontRegular, 8.8, MAX_LINE_WIDTH),
      fontRegular,
      8.8,
      rgb(0.45, 0.47, 0.43),
      13,
    );
  }
  y -= 6;

  page.drawLine({
    start: { x: MARGIN, y },
    end: { x: PAGE_WIDTH - MARGIN, y },
    thickness: 1,
    color: rgb(0.64, 0.72, 0.25),
  });
  y -= 16;

  // Render markdown sections
  const rawLines = markdown.split(/\r?\n/);
  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      y -= 5;
      continue;
    }

    if (trimmed.startsWith("## ") || trimmed.startsWith("### ")) {
      const heading = stripMarkdownInline(trimmed.replace(/^#{2,3}\s+/, ""));
      ensureSpace(32);
      y -= 6;
      drawLines(
        wrapText(heading, fontBold, 12, MAX_LINE_WIDTH),
        fontBold,
        12,
        rgb(0.24, 0.32, 0.08),
        16,
      );
      y -= 2;
      continue;
    }

    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      const bulletText = stripMarkdownInline(trimmed.slice(2));
      const wrapped = wrapText(`- ${bulletText}`, fontRegular, 10, MAX_LINE_WIDTH - 10);
      drawLines(wrapped, fontRegular, 10, rgb(0.14, 0.15, 0.13), 14.5, 10);
      y -= 1.5;
      continue;
    }

    const para = stripMarkdownInline(trimmed);
    const wrapped = wrapText(para, fontRegular, 10, MAX_LINE_WIDTH);
    drawLines(wrapped, fontRegular, 10, rgb(0.14, 0.15, 0.13), 14.5);
    y -= 2;
  }

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}

export async function runBackgroundCompanyResearch(options: {
  input: CompanyResearchInput;
  projectId: string | null;
  driveFolderId: string | null;
}): Promise<void> {
  const { input, projectId, driveFolderId } = options;
  if (!input.websiteUrl?.trim() && !input.socialLinks?.trim()) {
    return;
  }

  const markdown = await generateCompanyResearchMarkdown(input);
  if (!markdown) return;

  // 1. Upload 2-page PDF into the client's Google Drive onboarding folder
  if (driveFolderId) {
    try {
      const pdfBuffer = await renderCompanyResearchPdf(input, markdown);
      const accessToken = await getGoogleDriveAccessToken();
      const safeName = input.companyName.replace(/[\\/:*?"<>|]+/g, "-");
      await uploadFileToDrive(accessToken, {
        name: `${safeName} - Company Research.pdf`,
        mimeType: "application/pdf",
        data: pdfBuffer,
        parentFolderId: driveFolderId,
      });
    } catch (driveErr) {
      console.warn("[company-research] Drive PDF upload failed:", driveErr);
    }
  }

  // 2. Append research summary into Supabase project brief
  if (projectId) {
    try {
      const supabase = createAdminClient();
      const { data: existing } = await supabase
        .from("projects")
        .select("brief")
        .eq("id", projectId)
        .maybeSingle();

      const baseBrief = (existing?.brief || "").trim();
      const combinedBrief = baseBrief
        ? `${baseBrief}\n\n--- AI Company Research ---\n${markdown}`
        : `--- AI Company Research ---\n${markdown}`;

      await supabase
        .from("projects")
        .update({ brief: combinedBrief })
        .eq("id", projectId);
    } catch (dbErr) {
      console.warn("[company-research] Failed to append research to project brief:", dbErr);
    }
  }
}
