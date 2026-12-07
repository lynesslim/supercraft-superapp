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
  ROOT_ID,
  SITEMAP_MASTER_PROMPT,
  sitemapGenerationSchema,
  toRelumeFlowGraph,
} from "@/utils/sitemap-prompt";
import { createAdminClient, createClient } from "@/utils/supabase/server";
import type { Edge, Node } from "@xyflow/react";
import type { SitemapNodeData } from "@/types/sitemap";

export const runtime = "nodejs";
export const maxDuration = 180;

function formatCurrentSitemap(nodes: Node<SitemapNodeData>[], edges: Edge[]) {
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const children = new Map<string, string[]>();
  for (const edge of edges) {
    children.set(edge.source, [...(children.get(edge.source) ?? []), edge.target]);
  }

  const lines: string[] = [];
  function visit(id: string, depth: number) {
    const node = nodeById.get(id);
    if (!node) return;
    if (id !== ROOT_ID) {
      const indent = "  ".repeat(Math.max(0, depth));
      const typeLabel = node.data.nodeType ? ` [${node.data.nodeType}]` : "";
      lines.push(
        `${indent}- ${node.data.title} (id: ${node.id}, path: ${node.data.path})${typeLabel}${
          node.data.purpose ? ` — ${node.data.purpose}` : ""
        }`,
      );
      if (node.data.sectionCards && node.data.sectionCards.length > 0) {
        node.data.sectionCards.forEach((card, idx) => {
          lines.push(
            `${indent}    ${idx + 1}. ${card.title}${card.format ? ` [${card.format}]` : ""}: ${card.description}`,
          );
        });
      } else if (node.data.sections && node.data.sections.length > 0) {
        lines.push(`${indent}    Sections: ${node.data.sections.join(", ")}`);
      }
    }
    for (const childId of children.get(id) ?? []) {
      visit(childId, id === ROOT_ID ? 0 : depth + 1);
    }
  }

  visit(ROOT_ID, 0);
  for (const node of nodes) {
    if (node.id !== ROOT_ID && !edges.some((e) => e.target === node.id)) {
      visit(node.id, 0);
    }
  }
  return lines.join("\n");
}

type RegenerateRequest = {
  feedback: string;
  model?: string;
};

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authError = await requireApiRole(["superadmin", "employee"]);
  if (authError) return authError;

  const limited = rateLimitByRequest(request, "sitemaps:write", { limit: 40, windowMs: 60_000 });
  if (limited) return limited;
  requireEnv("openai");

  const { id } = await context.params;
  const supabase = await createClient();
  const adminSupabase = createAdminClient();

  const { data: sitemap, error: sitemapError } = await adminSupabase
    .from("sitemaps")
    .select("id,project_id,brief,nodes,edges")
    .eq("id", id)
    .single();

  if (sitemapError || !sitemap) {
    return NextResponse.json({ error: "Sitemap not found." }, { status: 404 });
  }

  let body: RegenerateRequest;
  try {
    body = (await request.json()) as RegenerateRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { feedback, model } = body;
  const selectedModel = resolveSitemapModel(model);
  if (!feedback?.trim()) {
    return NextResponse.json({ error: "Feedback is required." }, { status: 400 });
  }

  const currentNodes = Array.isArray(sitemap.nodes) ? (sitemap.nodes as Node<SitemapNodeData>[]) : [];
  const currentEdges = Array.isArray(sitemap.edges) ? (sitemap.edges as Edge[]) : [];

  if (currentNodes.length === 0) {
    return NextResponse.json({ error: "No existing sitemap to regenerate." }, { status: 400 });
  }

  const currentSitemapText = formatCurrentSitemap(currentNodes, currentEdges);

  let projectContext = sitemap.brief ?? "";
  if (!projectContext && sitemap.project_id) {
    const { data: project } = await adminSupabase
      .from("projects")
      .select("summary,industry,usp,strategy_sheet,brief,additional_details")
      .eq("id", sitemap.project_id)
      .maybeSingle();

    if (project) {
      projectContext = [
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
  }

  if (!projectContext) {
    return NextResponse.json(
      { error: "No project context found. Add brief or project details first." },
      { status: 400 },
    );
  }

  try {
    const userPrompt = `Project context:
${projectContext}

Current sitemap and page section flow (${Math.max(0, currentNodes.length - 1)} pages):
${currentSitemapText}

Requested revision feedback:
${feedback.trim()}

Revision rules:
1. Apply the user's feedback thoughtfully across both sitemap hierarchy and page-by-page section flows.
2. Preserve untouched existing pages and their rich sectionCards unless the feedback asks to add, split, merge, reorder, or remove them.
3. Ensure every page retains tailored sectionCards (each with working title, visitorQuestion, 1-2 sentence business-specific description, format, evidence, ctaDestination).`;

    const result = await generateObject({
      model: openai(selectedModel),
      system: SITEMAP_MASTER_PROMPT,
      prompt: userPrompt,
      schema: sitemapGenerationSchema,
      schemaName: "ClientWebsiteSitemap",
      providerOptions: { openai: { reasoningEffort: "low" } },
    });

    const normalizedPages = normalizeGeneratedPages(result.object.pages);
    const graph = toRelumeFlowGraph(
      normalizedPages,
      result.object.architecture,
      result.object.projectName ? `${result.object.projectName} Sitemap` : "Sitemap",
    );

    const { error: updateError } = await supabase
      .from("sitemaps")
      .update({
        nodes: graph.nodes,
        edges: graph.edges,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (updateError) {
      logServerError("sitemap.regenerate.save_failed", updateError, { sitemapId: id });
    }

    return NextResponse.json({
      brief: projectContext,
      nodes: graph.nodes,
      edges: graph.edges,
      strategy: result.object.strategy,
      architecture: result.object.architecture,
    });
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    logServerError("sitemap.regenerate.failed", error, { sitemapId: id, feedback });
    return NextResponse.json(
      {
        error: "Regeneration failed.",
        detail: errMsg,
      },
      { status: 500 },
    );
  }
}
