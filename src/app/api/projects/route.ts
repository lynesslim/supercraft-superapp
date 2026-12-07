import { openai } from "@ai-sdk/openai";
import { generateObject, jsonSchema } from "ai";
import type { JSONSchema7 } from "ai";
import { NextResponse } from "next/server";
import { requireApiRole } from "@/utils/auth";
import { runBackgroundCompanyResearch } from "@/utils/company-research";
import { createDriveFolder, getGoogleDriveAccessToken } from "@/utils/google-drive";
import { provisionAndNotifyProject } from "@/utils/provision-project";
import { logServerError } from "@/utils/server-log";
import { rateLimitByRequest } from "@/utils/rate-limit";
import { createAdminClient } from "@/utils/supabase/server";
import { validateTextLength } from "@/utils/validation";

export const runtime = "nodejs";

type ProjectStrategy = {
  brief: string;
  industry: string;
  summary: string;
  usp: string;
  strategy_sheet: string;
};

const strategyJsonSchema: JSONSchema7 = {
  type: "object",
  additionalProperties: false,
  required: ["brief", "industry", "summary", "usp", "strategy_sheet"],
  properties: {
    brief: { type: "string" },
    industry: { type: "string" },
    summary: { type: "string" },
    usp: { type: "string" },
    strategy_sheet: { type: "string" },
  },
};

const strategySchema = jsonSchema<ProjectStrategy>(strategyJsonSchema);

function buildStrategyPrompt({
  additionalDetails,
  brief,
  name,
  urls,
}: {
  additionalDetails: string;
  brief: string;
  name: string;
  urls?: string[];
}) {
  const urlInstruction = urls?.length
    ? `

Supplied URLs detected in additional details:
${urls.map((url) => `- ${url}`).join("\n")}
`
    : "";

  return `Project name:
${name}

Client brief:
${brief || "No formal brief provided."}

Additional details:
${additionalDetails || "No additional details provided."}${urlInstruction}`;
}

function extractUrls(value: string) {
  const matches = value.match(/\b(?:https?:\/\/|www\.)[^\s<>"'`]+/gi) ?? [];
  const urls = new Set<string>();

  for (const match of matches) {
    const trimmed = match.replace(/[),.;:!?]+$/g, "");
    const withProtocol = trimmed.startsWith("www.") ? `https://${trimmed}` : trimmed;

    try {
      const url = new URL(withProtocol);

      if (url.protocol === "http:" || url.protocol === "https:") {
        urls.add(url.toString());
      }
    } catch {
      // Ignore malformed URL-like text.
    }
  }

  return [...urls];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseProjectStrategy(value: unknown): ProjectStrategy {
  if (!isRecord(value)) {
    throw new Error("OpenAI returned an invalid strategy payload.");
  }

  const { brief, industry, summary, usp, strategy_sheet } = value;

  if (
    typeof brief !== "string" ||
    typeof industry !== "string" ||
    typeof summary !== "string" ||
    typeof usp !== "string" ||
    typeof strategy_sheet !== "string"
  ) {
    throw new Error("OpenAI returned an incomplete strategy payload.");
  }

  return { brief, industry, summary, usp, strategy_sheet };
}

function buildFallbackProjectStrategy({
  additionalDetails,
  brief,
  name,
}: {
  additionalDetails: string;
  brief: string;
  name: string;
}): ProjectStrategy {
  const context = [brief, additionalDetails].filter(Boolean).join("\n\n").trim();
  const summary =
    context.length > 0
      ? context.slice(0, 700)
      : `${name} project workspace created without AI-generated strategy.`;

  return {
    brief: context || "No formal brief provided.",
    industry: "Not specified",
    summary,
    usp: "To be refined",
    strategy_sheet:
      "AI strategy generation was unavailable, so this project was created with the submitted brief. Review and refine the project strategy from the project overview.",
  };
}

function buildPendingPdfProjectStrategy(brief: string): ProjectStrategy {
  return {
    brief,
    industry: "Pending PDF analysis",
    summary: "PDF analysis is pending.",
    usp: "Pending PDF analysis",
    strategy_sheet: "PDF analysis is pending.",
  };
}

function buildPendingPdfBrief(briefText: string) {
  return [briefText, "PDF brief uploaded. AI document analysis is pending."]
    .filter(Boolean)
    .join("\n\n");
}

function extractResponseText(payload: unknown) {
  if (!isRecord(payload)) {
    return "";
  }

  if (typeof payload.output_text === "string") {
    return payload.output_text;
  }

  if (!Array.isArray(payload.output)) {
    return "";
  }

  for (const item of payload.output) {
    if (!isRecord(item) || !Array.isArray(item.content)) {
      continue;
    }

    for (const content of item.content) {
      if (isRecord(content) && typeof content.text === "string") {
        return content.text;
      }
    }
  }

  return "";
}

function slugify(value: string) {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "project"
  );
}

function createFeedbackPasscode() {
  return "1234";
}

function isValidDateValue(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime());
}

function addOneYearDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCFullYear(date.getUTCFullYear() + 1);
  return date.toISOString().slice(0, 10);
}

function todayDate() {
  return new Date().toISOString().slice(0, 10);
}

async function getSystemPrompt(name: string) {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("system_prompts")
    .select("prompt_text")
    .eq("name", name)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data?.prompt_text?.trim()) {
    throw new Error(`Missing system prompt: ${name}. Add it in Prompt Lab first.`);
  }

  return data.prompt_text.trim();
}

function withProjectBriefInstruction(systemPrompt: string) {
  return `${systemPrompt}

For project creation, the structured output must include brief as a consolidated client/project brief. brief should preserve the useful specifics from the submitted brief and additional details; it must not duplicate the summary field. summary should remain a short overview only.`;
}

async function generateProjectStrategyWithAiSdk({
  additionalDetails,
  brief,
  name,
  systemPrompt,
}: {
  additionalDetails: string;
  brief: string;
  name: string;
  systemPrompt: string;
}) {
  const result = await generateObject({
    model: openai("gpt-4o-mini"),
    schema: strategySchema,
    schemaName: "ProjectStrategy",
    system: withProjectBriefInstruction(systemPrompt),
    prompt: buildStrategyPrompt({ additionalDetails, brief, name }),
    temperature: 0.35,
  });

  return result.object;
}

async function generateProjectStrategyWithWebSearch({
  additionalDetails,
  brief,
  name,
  systemPrompt,
  urls,
}: {
  additionalDetails: string;
  brief: string;
  name: string;
  systemPrompt: string;
  urls: string[];
}) {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is required to generate strategy from website links.");
  }

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.OPENAI_RESPONSES_MODEL ?? "gpt-4o-mini",
      instructions: withProjectBriefInstruction(systemPrompt),
      input: buildStrategyPrompt({ additionalDetails, brief, name, urls }),
      tools: [{ type: "web_search" }],
      tool_choice: "auto",
      text: {
        format: {
          type: "json_schema",
          name: "ProjectStrategy",
          strict: true,
          schema: strategyJsonSchema,
        },
      },
      temperature: 0.35,
    }),
  });

  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      isRecord(payload) && isRecord(payload.error) && typeof payload.error.message === "string"
        ? payload.error.message
        : "OpenAI Responses API request failed.";
    throw new Error(message);
  }

  const text = extractResponseText(payload);

  if (!text) {
    throw new Error("OpenAI Responses API returned no strategy text.");
  }

  return parseProjectStrategy(JSON.parse(text));
}

async function generateProjectStrategy({
  additionalDetails,
  brief,
  name,
  systemPrompt,
}: {
  additionalDetails: string;
  brief: string;
  name: string;
  systemPrompt: string;
}) {
  const urls = extractUrls(additionalDetails);

  if (urls.length > 0) {
    return generateProjectStrategyWithWebSearch({
      additionalDetails,
      brief,
      name,
      systemPrompt,
      urls,
    });
  }

  return generateProjectStrategyWithAiSdk({
    additionalDetails,
    brief,
    name,
    systemPrompt,
  });
}

async function generateProjectStrategyOrFallback({
  additionalDetails,
  brief,
  name,
  systemPrompt,
}: {
  additionalDetails: string;
  brief: string;
  name: string;
  systemPrompt: string;
}) {
  try {
    return {
      strategy: await generateProjectStrategy({
        additionalDetails,
        brief,
        name,
        systemPrompt,
      }),
      usedFallbackStrategy: false,
    };
  } catch (error) {
    logServerError("project.strategy.generate.failed", error, { projectName: name });

    return {
      strategy: buildFallbackProjectStrategy({ additionalDetails, brief, name }),
      usedFallbackStrategy: true,
    };
  }
}

async function insertProject({
  additionalDetails,
  submittedBrief,
  name,
  stagingBaseUrl,
  startDate,
  strategy,
}: {
  additionalDetails: string;
  submittedBrief: string;
  name: string;
  stagingBaseUrl: string;
  startDate: string;
  strategy: ProjectStrategy;
}) {
  const supabase = createAdminClient();
  const basePayload = {
    embed_public_key: crypto.randomUUID(),
    feedback_passcode: createFeedbackPasscode(),
    name,
    slug: `${slugify(name)}-${crypto.randomUUID().slice(0, 8)}`,
    start_date: startDate,
    staging_base_url: stagingBaseUrl || "https://staging.example.com",
    expiry_date: addOneYearDate(startDate),
  };
  const strategyBrief = strategy.brief.trim() || submittedBrief;
  const strategyPayload = {
    additional_details: additionalDetails,
    brief: strategyBrief,
    industry: strategy.industry,
    summary: strategy.summary,
    strategy_sheet: strategy.strategy_sheet,
    updated_at: new Date().toISOString(),
    usp: strategy.usp,
  };

  const { data, error } = await supabase
    .from("projects")
    .insert({ ...basePayload, ...strategyPayload })
    .select("id")
    .single();

  if (!error && data?.id) {
    return { projectId: data.id as string, usedFallbackContext: false, strategyPayload };
  }

  if (!error || !/column .* does not exist|schema cache/i.test(error.message)) {
    throw new Error(error?.message ?? "Unable to create project.");
  }

  const fallback = await supabase.from("projects").insert(basePayload).select("id").single();

  if (fallback.error || !fallback.data?.id) {
    throw new Error(fallback.error?.message ?? "Unable to create project.");
  }

  await supabase.from("sitemaps").insert({
    brief: JSON.stringify({
      ...strategyPayload,
      __type: "project_context",
    }),
    edges: [],
    nodes: [],
    project_id: fallback.data.id,
    updated_at: new Date().toISOString(),
  });

  return { projectId: fallback.data.id as string, usedFallbackContext: true, strategyPayload };
}

export async function GET(request: Request) {
  const authError = await requireApiRole(["superadmin", "employee"]);
  if (authError) return authError;
  const limited = rateLimitByRequest(request, "projects:get", { limit: 120, windowMs: 60_000 });
  if (limited) return limited;

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("projects")
    .select("id, name, logo_url, accent_color")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ projects: data ?? [] });
}

export async function POST(request: Request) {
  const authError = await requireApiRole(["superadmin", "employee"]);
  if (authError) return authError;
  const limited = rateLimitByRequest(request, "projects:create", {
    limit: 12,
    windowMs: 60_000,
  });
  if (limited) return limited;

  let formData: FormData;

  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data." }, { status: 400 });
  }

  const name = String(formData.get("name") ?? "").trim();
  const briefText = String(formData.get("brief") ?? "").trim();
  const additionalDetails = String(formData.get("additional_details") ?? "").trim();
  const hasDocuments = String(formData.get("has_documents") ?? "") === "true";
  const autoProvision = String(formData.get("auto_provision") ?? "") === "true";
  const includeWooCommerce = String(formData.get("include_woocommerce") ?? "") === "true";
  const stagingBaseUrl = String(formData.get("staging_base_url") ?? "").trim();
  const startDate = String(formData.get("start_date") ?? "").trim() || todayDate();

  if (!name) {
    return NextResponse.json({ error: "Project name is required." }, { status: 400 });
  }

  if (!isValidDateValue(startDate)) {
    return NextResponse.json({ error: "Start date must be a valid date." }, { status: 400 });
  }

  for (const [value, label] of [
    [name, "Project name"],
    [briefText, "Brief text"],
    [additionalDetails, "Additional details"],
  ] as const) {
    const textError = validateTextLength(value, label);
    if (textError) return textError;
  }

  const brief = hasDocuments
    ? buildPendingPdfBrief(briefText)
    : briefText || "No formal brief provided.";

  try {
    const strategyResult = hasDocuments
      ? { strategy: buildPendingPdfProjectStrategy(brief), usedFallbackStrategy: false }
      : await generateProjectStrategyOrFallback({
          additionalDetails,
          brief,
          name,
          systemPrompt: await getSystemPrompt("project_strategy_generator"),
        });
    const project = await insertProject({
      additionalDetails,
      name,
      stagingBaseUrl,
      startDate,
      submittedBrief: brief,
      strategy: strategyResult.strategy,
    });

    if (autoProvision) {
      const supabase = createAdminClient();
      let driveFolderId: string | null = null;

      const parentFolderId = process.env.GOOGLE_ONBOARDING_DRIVE_FOLDER_ID?.trim();
      if (parentFolderId) {
        try {
          const accessToken = await getGoogleDriveAccessToken();
          const folder = await createDriveFolder(accessToken, name, parentFolderId);
          driveFolderId = folder.id;
          if (folder.webViewLink) {
            const updatedDetails = additionalDetails
              ? `Google Drive Folder: ${folder.webViewLink}\n${additionalDetails}`
              : `Google Drive Folder: ${folder.webViewLink}`;
            await supabase
              .from("projects")
              .update({ additional_details: updatedDetails })
              .eq("id", project.projectId);
          }
        } catch (driveErr) {
          console.warn("[projects/create] Google Drive folder creation skipped:", driveErr);
        }
      }

      if (process.env.HOSTINGER_API_TOKEN) {
        void provisionAndNotifyProject(project.projectId, {
          includeWooCommerce,
        }).catch((provErr) => {
          console.warn("[projects/create] Hostinger provision failed:", provErr);
        });
      }

      const detectedUrls = extractUrls([stagingBaseUrl, briefText, additionalDetails].filter(Boolean).join("\n"));
      const websiteUrl = stagingBaseUrl || detectedUrls[0];
      if (websiteUrl || detectedUrls.length > 0) {
        void runBackgroundCompanyResearch({
          input: {
            companyName: name,
            industry: strategyResult.strategy.industry,
            websiteUrl: websiteUrl || undefined,
            socialLinks: detectedUrls.join("\n") || undefined,
            businessSummary: strategyResult.strategy.summary,
            websiteType: includeWooCommerce ? "ecommerce" : undefined,
          },
          projectId: project.projectId,
          driveFolderId,
        }).catch((resErr) => {
          console.warn("[projects/create] Background company research skipped:", resErr);
        });
      }
    }

    if (request.headers.get("accept")?.includes("text/html")) {
      return NextResponse.redirect(new URL(`/projects/${project.projectId}`, request.url), 303);
    }

    return NextResponse.json({
      ...project,
      documents: [],
      strategy: strategyResult.strategy,
      warning: strategyResult.usedFallbackStrategy
        ? "Project created, but AI strategy generation was unavailable. Review and refine the strategy from the project overview."
        : hasDocuments
          ? "Project created. PDF analysis is running in the background."
        : undefined,
    });
  } catch (error) {
    logServerError("project.create.failed", error);
    return NextResponse.json({ error: "Unable to create project." }, { status: 500 });
  }
}
