import { openai } from "@ai-sdk/openai";
import { generateObject } from "ai";
import { NextResponse } from "next/server";
import { requireApiRole } from "@/utils/auth";
import { requireEnv } from "@/utils/env";
import { rateLimitByRequest } from "@/utils/rate-limit";
import { logServerError } from "@/utils/server-log";
import {
  normalizeGeneratedPages,
  resolveSitemapModel,
  SITEMAP_MASTER_PROMPT,
  sitemapGenerationSchema,
  toRelumeFlowGraph,
} from "@/utils/sitemap-prompt";
import { createAdminClient, createClient } from "@/utils/supabase/server";
import { validatePdfFiles, validateTextLength } from "@/utils/validation";

export const runtime = "nodejs";
export const maxDuration = 180;

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "page";
}

function createFeedbackPasscode() {
  return "1234";
}

const PDF_ANALYSIS_REQUIRED_MESSAGE = "PDF analysis must finish before generating a sitemap.";

async function extractPdfText(file: File) {
  const buffer = Buffer.from(await file.arrayBuffer());
  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({ data: buffer });

  try {
    const parsed = await parser.getText();
    return parsed.text.trim();
  } finally {
    await parser.destroy();
  }
}

async function getOrCreateProjectId({
  projectId,
  projectName,
  supabase,
}: {
  projectId?: FormDataEntryValue | null;
  projectName: string;
  supabase: ReturnType<typeof createAdminClient>;
}) {
  if (typeof projectId === "string" && projectId.trim()) {
    const id = projectId.trim();
    const { data, error } = await supabase.from("projects").select("id").eq("id", id).single();

    if (error || !data) {
      throw new Error(error?.message ?? "Project not found.");
    }

    return data.id as string;
  }

  const { data, error } = await supabase
    .from("projects")
    .insert({
      name: projectName.trim() || "Untitled project",
      slug: `${slugify(projectName)}-${crypto.randomUUID().slice(0, 8)}`,
      staging_base_url: "https://staging.example.com",
      embed_public_key: crypto.randomUUID(),
      feedback_passcode: createFeedbackPasscode(),
    })
    .select("id")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Unable to create project.");
  }

  return data.id as string;
}

function parseProjectContext(value: string | null | undefined) {
  if (!value) return "";

  try {
    const parsed = JSON.parse(value) as {
      __type?: string;
      additional_details?: string;
      brief?: string;
      industry?: string;
      summary?: string;
      strategy_sheet?: string;
      usp?: string;
    };

    if (parsed.__type !== "project_context") return "";

    return [
      parsed.brief,
      parsed.additional_details && `Additional details:\n${parsed.additional_details}`,
      parsed.summary && `Project summary:\n${parsed.summary}`,
      parsed.industry && `Industry:\n${parsed.industry}`,
      parsed.usp && `USP:\n${parsed.usp}`,
      parsed.strategy_sheet && `Strategy sheet:\n${parsed.strategy_sheet}`,
    ]
      .filter(Boolean)
      .join("\n\n");
  } catch {
    return "";
  }
}

function projectRowToBrief(project: {
  additional_details?: string | null;
  brief?: string | null;
  industry?: string | null;
  summary?: string | null;
  strategy_sheet?: string | null;
  usp?: string | null;
}) {
  return [
    project.summary && `Project summary:\n${project.summary}`,
    project.industry && `Industry:\n${project.industry}`,
    project.usp && `USP:\n${project.usp}`,
    project.strategy_sheet && `Strategy sheet:\n${project.strategy_sheet}`,
    project.brief && `Brief:\n${project.brief}`,
    project.additional_details && `Additional details:\n${project.additional_details}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

async function getProjectContextBrief({
  projectId,
  supabase,
}: {
  projectId: FormDataEntryValue | null;
  supabase: ReturnType<typeof createAdminClient>;
}) {
  if (typeof projectId !== "string" || !projectId.trim()) return "";
  const id = projectId.trim();

  const { data: project } = await supabase
    .from("projects")
    .select("summary,industry,usp,strategy_sheet,brief,additional_details")
    .eq("id", id)
    .maybeSingle();

  const projectBrief = project ? projectRowToBrief(project) : "";

  if (projectBrief) {
    return projectBrief;
  }

  const { data } = await supabase
    .from("sitemaps")
    .select("brief,nodes,updated_at")
    .eq("project_id", id)
    .order("updated_at", { ascending: false });

  const contextRow = (data ?? []).find((row) => {
    const nodes = Array.isArray(row.nodes) ? row.nodes : [];
    return nodes.length === 0 && parseProjectContext(row.brief);
  });

  return parseProjectContext(contextRow?.brief);
}

async function validateProjectDocumentsReady({
  projectId,
  supabase,
}: {
  projectId: FormDataEntryValue | null;
  supabase: ReturnType<typeof createAdminClient>;
}) {
  if (typeof projectId !== "string" || !projectId.trim()) return null;

  const { data, error } = await supabase
    .from("project_documents")
    .select("analysis_status")
    .eq("project_id", projectId.trim());

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const hasIncompleteDocument = (data ?? []).some(
    (document) => document.analysis_status !== "ready",
  );

  if (!hasIncompleteDocument) return null;

  return NextResponse.json({ error: PDF_ANALYSIS_REQUIRED_MESSAGE }, { status: 409 });
}

export async function POST(request: Request) {
  const authError = await requireApiRole(["superadmin", "employee"]);
  if (authError) return authError;
  const limited = rateLimitByRequest(request, "sitemaps:generate", { limit: 20, windowMs: 60_000 });
  if (limited) return limited;
  requireEnv("openai");

  let formData: FormData;

  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data." }, { status: 400 });
  }

  const briefText = String(formData.get("brief") ?? "").trim();
  const requestedProjectId = formData.get("projectId");
  const selectedModel = resolveSitemapModel(formData.get("model"));
  const pdf = formData.get("pdf");
  let pdfText = "";
  const files = pdf instanceof File && pdf.size > 0 ? [pdf] : [];
  const pdfValidationError = validatePdfFiles(files);
  if (pdfValidationError) return pdfValidationError;

  let adminSupabase: ReturnType<typeof createAdminClient>;

  try {
    adminSupabase = createAdminClient();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Missing Supabase admin client.";
    return NextResponse.json({ error: message }, { status: 500 });
  }

  const projectDocumentsError = await validateProjectDocumentsReady({
    projectId: requestedProjectId,
    supabase: adminSupabase,
  });
  if (projectDocumentsError) return projectDocumentsError;

  if (pdf instanceof File && pdf.size > 0) {
    try {
      pdfText = await extractPdfText(pdf);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to parse PDF brief.";
      return NextResponse.json({ error: message }, { status: 400 });
    }
  }

  let combinedBrief = [briefText, pdfText && `PDF brief extract:\n${pdfText}`]
    .filter(Boolean)
    .join("\n\n")
    .trim();
  const briefError = validateTextLength(combinedBrief, "Brief");
  if (briefError) return briefError;

  const supabase = await createClient();

  if (!combinedBrief) {
    combinedBrief = await getProjectContextBrief({
      projectId: requestedProjectId,
      supabase: adminSupabase,
    });
  }

  if (!combinedBrief) {
    return NextResponse.json(
      { error: "Add brief text, upload a PDF, or create the project with strategy context first." },
      { status: 400 },
    );
  }

  try {
    const result = await generateObject({
      model: openai(selectedModel),
      system: SITEMAP_MASTER_PROMPT,
      prompt: `Project brief and context:\n${combinedBrief}`,
      schema: sitemapGenerationSchema,
      schemaName: "ClientWebsiteSitemap",
      providerOptions: { openai: { reasoningEffort: "low" } },
    });

    const normalizedPages = normalizeGeneratedPages(result.object.pages);
    const sitemap = {
      ...result.object,
      pages: normalizedPages,
    };
    const graph = toRelumeFlowGraph(
      sitemap.pages,
      sitemap.architecture,
      sitemap.projectName ? `${sitemap.projectName} Sitemap` : "Sitemap",
    );
    const projectId = await getOrCreateProjectId({
      projectId: requestedProjectId,
      projectName: sitemap.projectName,
      supabase: adminSupabase,
    });

    const { data: saved, error: saveError } = await supabase
      .from("sitemaps")
      .insert({
        project_id: projectId,
        brief: combinedBrief,
        nodes: graph.nodes,
        edges: graph.edges,
        updated_at: new Date().toISOString(),
      })
      .select("id")
      .single();

    if (saveError) {
      return NextResponse.json({ error: saveError.message }, { status: 500 });
    }

    return NextResponse.json({
      brief: combinedBrief,
      projectId,
      sitemapId: saved.id,
      sitemap,
      ...graph,
    });
  } catch (error) {
    logServerError("sitemap.generate.failed", error);
    return NextResponse.json({ error: "Unable to generate sitemap." }, { status: 500 });
  }
}
