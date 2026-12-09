import { readFile } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { WEBSITE_REFERENCES } from "@/app/onboarding/data/references";
import type { OnboardingData } from "@/app/onboarding/types";
import {
  createDriveFolder,
  getGoogleDriveAccessToken,
  uploadFileToDrive,
} from "@/utils/google-drive";
import { generateOnboardingPdf } from "@/utils/onboarding-pdf";
import { runBackgroundCompanyResearch } from "@/utils/company-research";
import { provisionAndNotifyProject } from "@/utils/provision-project";
import { createAdminClient } from "@/utils/supabase/server";

function slugify(value: string) {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "project"
  );
}

function buildOnboardingBrief(body: Partial<OnboardingData>, industryValue: string | null) {
  const lines: string[] = [];
  if (industryValue) lines.push(`Industry: ${industryValue}`);
  if (body.businessSummary?.trim()) lines.push(`Business Summary: ${body.businessSummary.trim()}`);
  if (body.websiteType) lines.push(`Website Type: ${body.websiteType}`);
  if (body.primaryGoal?.trim()) lines.push(`Primary Goal: ${body.primaryGoal.trim()}`);
  if (body.websiteUrl?.trim()) lines.push(`Existing Website: ${body.websiteUrl.trim()}`);
  if (body.websitePainPoints?.length) {
    lines.push(`Current Website Pain Points: ${body.websitePainPoints.join(", ")}`);
  }
  if (body.websiteFeedback?.trim()) {
    lines.push(`Current Website Feedback: ${body.websiteFeedback.trim()}`);
  }
  if (body.socialLinks?.trim()) lines.push(`Social Links: ${body.socialLinks.trim()}`);
  if (body.materialsLink?.trim()) lines.push(`Materials Link: ${body.materialsLink.trim()}`);
  if (body.logoLink?.trim()) lines.push(`Logo Link: ${body.logoLink.trim()}`);
  if (body.contactChannel?.trim()) lines.push(`Preferred Contact: ${body.contactChannel.trim()}`);
  return lines.join("\n") || null;
}

function buildAdditionalDetails(body: Partial<OnboardingData>) {
  const parts: string[] = [];
  if (body.ownsDomain === true && body.existingDomain?.trim()) {
    parts.push(`Existing Domain: ${body.existingDomain.trim()}`);
  } else if (body.ownsDomain === false) {
    const choices = (body.domainChoices ?? []).map((c) => c.trim()).filter(Boolean);
    if (choices.length) parts.push(`Preferred Domains: ${choices.join(", ")}`);
    if (body.suggestDomain) parts.push("Requested domain name suggestions");
  }
  if (body.integrations?.length) {
    parts.push(`Integrations: ${body.integrations.join(", ")}`);
  }
  if (body.likedReferences?.length) {
    const likedSummary = body.likedReferences
      .map((r) => (r.sourceUrl ? `${r.title} (${r.sourceUrl})` : r.title))
      .join("; ");
    parts.push(`Liked Design References: ${likedSummary}`);
  } else if (body.likedReferenceIds?.length) {
    parts.push(`Liked Reference IDs: ${body.likedReferenceIds.join(", ")}`);
  }
  if (body.referenceLinks?.length) {
    const links = body.referenceLinks
      .map((item) => (item.note?.trim() ? `${item.url} (${item.note.trim()})` : item.url))
      .join("; ");
    parts.push(`Reference Links: ${links}`);
  }
  return parts.join("\n") || null;
}

function parseDataUrl(dataUrl: string): { mimeType: string; buffer: Buffer } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return {
    mimeType: match[1] || "application/octet-stream",
    buffer: Buffer.from(match[2], "base64"),
  };
}

function cleanPathname(rawPath: string): string {
  if (rawPath.startsWith("http://") || rawPath.startsWith("https://")) {
    try {
      return new URL(rawPath).pathname;
    } catch {
      return rawPath.split(/[?#]/)[0] || rawPath;
    }
  }
  return rawPath.split(/[?#]/)[0] || rawPath;
}

function mimeTypeFromPath(filePath: string): string {
  const ext = path.extname(cleanPathname(filePath)).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  if (ext === ".svg") return "image/svg+xml";
  return "application/octet-stream";
}

function extensionForImage(mimeType: string, imageUrl: string): string {
  const bareMime = mimeType.split(";")[0].trim().toLowerCase();
  if (bareMime === "image/jpeg" || bareMime === "image/jpg") return ".jpg";
  if (bareMime === "image/png") return ".png";
  if (bareMime === "image/webp") return ".webp";
  if (bareMime === "image/gif") return ".gif";
  if (bareMime === "image/svg+xml") return ".svg";
  const urlExt = path.extname(cleanPathname(imageUrl)).toLowerCase();
  if ([".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"].includes(urlExt)) {
    return urlExt === ".jpeg" ? ".jpg" : urlExt;
  }
  return ".png";
}

async function syncOnboardingToGoogleDrive(
  body: Partial<OnboardingData>,
  options: { companyName: string; projectId: string | null; submissionId: string | null },
): Promise<{ folderId: string; webViewLink: string } | null> {
  const parentFolderId = process.env.GOOGLE_ONBOARDING_DRIVE_FOLDER_ID?.trim();
  if (!parentFolderId) return null;

  const accessToken = await getGoogleDriveAccessToken();
  const folder = await createDriveFolder(accessToken, options.companyName, parentFolderId);

  const pdfBytes = await generateOnboardingPdf(body, {
    projectId: options.projectId,
    submissionId: options.submissionId,
  });
  const safeName = options.companyName.replace(/[\\/:*?"<>|]+/g, "-");
  await uploadFileToDrive(accessToken, {
    name: `${safeName} - Onboarding Brief.pdf`,
    mimeType: "application/pdf",
    data: pdfBytes,
    parentFolderId: folder.id,
  });

  // Upload selected reference images (dynamic SerpAPI refs + static catalog)
  const likedRefsMap = new Map<string, { title: string; imageUrl: string }>();
  for (const r of body.likedReferences ?? []) {
    if (r && r.id && r.imageUrl) {
      likedRefsMap.set(r.id, { title: r.title || r.id, imageUrl: r.imageUrl });
    }
  }
  for (const id of body.likedReferenceIds ?? []) {
    if (likedRefsMap.has(id)) continue;
    const found = WEBSITE_REFERENCES.find((r) => r.id === id);
    if (found?.imageUrl) {
      likedRefsMap.set(id, { title: found.title, imageUrl: found.imageUrl });
    }
  }
  const likedRefs = Array.from(likedRefsMap.values());

  if (likedRefs.length > 0) {
    const refsFolder = await createDriveFolder(accessToken, "Selected References", folder.id);
    await Promise.all(
      likedRefs.map(async (ref, idx) => {
        try {
          const imageUrl = ref.imageUrl!;
          let buffer: Buffer;
          let mimeType = mimeTypeFromPath(imageUrl);
          if (imageUrl.startsWith("http://") || imageUrl.startsWith("https://")) {
            const res = await fetch(imageUrl, { signal: AbortSignal.timeout(8000) });
            if (!res.ok) return;
            mimeType = res.headers.get("content-type") || mimeType;
            buffer = Buffer.from(await res.arrayBuffer());
          } else {
            const localPath = path.join(process.cwd(), "public", imageUrl.replace(/^\/+/, ""));
            buffer = await readFile(localPath);
          }
          const ext = extensionForImage(mimeType, imageUrl);
          const safeTitle = ref.title.replace(/[\\/:*?"<>|]+/g, "-").slice(0, 70).trim() || `Reference-${idx + 1}`;
          const refFileName = `${String(idx + 1).padStart(2, "0")} - ${safeTitle}${ext}`;
          await uploadFileToDrive(accessToken, {
            name: refFileName,
            mimeType: mimeType.split(";")[0].trim(),
            data: buffer,
            parentFolderId: refsFolder.id,
          });
        } catch (refErr) {
          console.warn("[onboarding/submit] Skipped reference upload:", refErr);
        }
      }),
    );
  }

  // Upload any client-attached materials (Step 4)
  const filesWithData = (body.uploadedFiles ?? []).filter((f) => Boolean(f.dataUrl));
  if (filesWithData.length > 0) {
    const materialsFolder = await createDriveFolder(accessToken, "Client Materials", folder.id);
    for (const file of filesWithData) {
      if (!file.dataUrl) continue;
      const parsed = parseDataUrl(file.dataUrl);
      if (!parsed) continue;
      await uploadFileToDrive(accessToken, {
        name: file.name || "uploaded-material",
        mimeType: file.type || parsed.mimeType,
        data: parsed.buffer,
        parentFolderId: materialsFolder.id,
      });
    }
  }

  // Upload any hi-res logo files (Step 4b)
  const logoFilesWithData = (body.logoFiles ?? []).filter((f) => Boolean(f.dataUrl));
  if (logoFilesWithData.length > 0) {
    const logoFolder = await createDriveFolder(accessToken, "Brand Logo", folder.id);
    for (const file of logoFilesWithData) {
      if (!file.dataUrl) continue;
      const parsed = parseDataUrl(file.dataUrl);
      if (!parsed) continue;
      await uploadFileToDrive(accessToken, {
        name: file.name || "brand-logo",
        mimeType: file.type || parsed.mimeType,
        data: parsed.buffer,
        parentFolderId: logoFolder.id,
      });
    }
  }

  return { folderId: folder.id, webViewLink: folder.webViewLink };
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<OnboardingData>;

    if (!body.companyName || !body.companyName.trim()) {
      return NextResponse.json(
        { error: "Company name is required." },
        { status: 400 },
      );
    }

    const companyName = body.companyName.trim();
    const fallbackId = `WAAS-${Date.now().toString(36).toUpperCase()}`;

    const trimmedIndustryDetails = body.industryDetails?.trim() || "";
    const industryValue = body.industry
      ? trimmedIndustryDetails
        ? `${body.industry}: ${trimmedIndustryDetails}`
        : body.industry
      : trimmedIndustryDetails || null;

    try {
      const supabase = createAdminClient();
      const today = new Date();
      const startDate = today.toISOString().slice(0, 10);
      const expiry = new Date(today);
      expiry.setUTCFullYear(expiry.getUTCFullYear() + 1);
      const expiryDate = expiry.toISOString().slice(0, 10);

      const additionalDetailsText = buildAdditionalDetails(body);

      const { data: projectData, error: projectError } = await supabase
        .from("projects")
        .insert({
          name: companyName,
          slug: `${slugify(companyName)}-${crypto.randomUUID().slice(0, 8)}`,
          embed_public_key: crypto.randomUUID(),
          feedback_passcode: "1234",
          staging_base_url:
            body.websiteUrl?.trim() ||
            body.existingDomain?.trim() ||
            "https://staging.example.com",
          start_date: startDate,
          expiry_date: expiryDate,
          industry: industryValue,
          summary: body.businessSummary?.trim() || null,
          brief: buildOnboardingBrief(body, industryValue),
          additional_details: additionalDetailsText,
          label: "Sprint",
        })
        .select("id")
        .single();

      if (projectError) {
        console.warn("[onboarding/submit] Project auto-create failed:", projectError.message);
      }

      const { data, error } = await supabase
        .from("waas_onboarding_submissions")
        .insert({
          company_name: companyName,
          industry: industryValue,
          website_type: body.websiteType || null,
          contact_channel: body.contactChannel || null,
          liked_reference_ids: body.likedReferenceIds ?? [],
          reference_links: body.referenceLinks ?? [],
          answers: body,
        })
        .select("id")
        .single();

      if (error) {
        console.warn("[onboarding/submit] Supabase insert skipped:", error.message);
      }

      let driveFolderUrl: string | null = null;
      let driveFolderId: string | null = null;
      try {
        const driveResult = await syncOnboardingToGoogleDrive(body, {
          companyName,
          projectId: projectData?.id ?? null,
          submissionId: data?.id ?? fallbackId,
        });
        driveFolderUrl = driveResult?.webViewLink ?? null;
        driveFolderId = driveResult?.folderId ?? null;
        if (driveFolderUrl && projectData?.id) {
          const updatedDetails = additionalDetailsText
            ? `Google Drive Folder: ${driveFolderUrl}\n${additionalDetailsText}`
            : `Google Drive Folder: ${driveFolderUrl}`;
          await supabase
            .from("projects")
            .update({ additional_details: updatedDetails })
            .eq("id", projectData.id);
        }
      } catch (driveErr) {
        console.warn("[onboarding/submit] Google Drive sync skipped:", driveErr);
      }

      if (data?.id || projectData?.id || driveFolderUrl) {
        if (projectData?.id && process.env.HOSTINGER_API_TOKEN) {
          void provisionAndNotifyProject(projectData.id, {
            includeWooCommerce: body.websiteType === "ecommerce",
          }).catch((provErr) => {
            console.warn("[onboarding/submit] Hostinger provision failed:", provErr);
          });
        }

        if (body.websiteUrl?.trim() || body.socialLinks?.trim()) {
          void runBackgroundCompanyResearch({
            input: {
              companyName,
              industry: industryValue,
              websiteUrl: body.websiteUrl,
              socialLinks: body.socialLinks,
              businessSummary: body.businessSummary,
              websiteType: body.websiteType,
              primaryGoal: body.primaryGoal,
            },
            projectId: projectData?.id ?? null,
            driveFolderId,
          }).catch((researchErr) => {
            console.warn("[onboarding/submit] Background company research failed:", researchErr);
          });
        }

        return NextResponse.json({
          id: data?.id ?? fallbackId,
          projectId: projectData?.id ?? null,
          driveFolderUrl,
          stored: Boolean(data?.id || projectData?.id),
        });
      }
    } catch (dbErr) {
      console.warn("[onboarding/submit] Admin client unavailable:", dbErr);
    }

    return NextResponse.json({ id: fallbackId, projectId: null, stored: false });
  } catch {
    return NextResponse.json(
      { error: "Invalid onboarding submission payload." },
      { status: 400 },
    );
  }
}
