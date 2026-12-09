import { openai } from "@ai-sdk/openai";
import { generateObject } from "ai";
import { NextResponse } from "next/server";
import { requireApiRole } from "@/utils/auth";
import { requireEnv } from "@/utils/env";
import { rateLimitByRequest } from "@/utils/rate-limit";
import { logServerError } from "@/utils/server-log";
import { createAdminClient } from "@/utils/supabase/server";
import {
  mapWalkthroughRow,
  normalizeWalkthroughPath,
  resolveWalkthroughVoice,
  synthesizeWalkthroughAudio,
  WALKTHROUGH_SYSTEM_PROMPT,
  walkthroughScriptSchema,
  type ExtractedDesignProfile,
  type ExtractedPageElement,
  type WalkthroughStep,
} from "@/utils/walkthrough-prompt";

export const runtime = "nodejs";
export const maxDuration = 120;

type GenerateWalkthroughBody = {
  urlPath?: string;
  siteTarget?: "staging" | "live";
  pageTitle?: string;
  elements?: ExtractedPageElement[];
  designProfile?: ExtractedDesignProfile;
  voice?: string;
  guidanceNotes?: string;
  includeHeader?: boolean;
  includeVisualDirection?: boolean;
  includeFooter?: boolean;
  enableAfterGenerate?: boolean;
};

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authError = await requireApiRole(["superadmin", "employee"]);
  if (authError) return authError;
  const limited = rateLimitByRequest(request, "walkthrough:generate", {
    limit: 20,
    windowMs: 60_000,
  });
  if (limited) return limited;
  requireEnv("openai");

  const { id } = await context.params;
  let body: GenerateWalkthroughBody;
  try {
    body = (await request.json()) as GenerateWalkthroughBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const urlPath = normalizeWalkthroughPath(body.urlPath);
  const siteTarget = body.siteTarget === "live" ? "live" : "staging";
  const voice = resolveWalkthroughVoice(body.voice);
  const guidanceNotes = (body.guidanceNotes || "").trim();
  const elements = Array.isArray(body.elements) ? body.elements : [];

  if (elements.length === 0) {
    return NextResponse.json(
      { error: "No visible sections found on this page yet. Wait for the page to finish loading and try again." },
      { status: 400 },
    );
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (payload: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
      };

      try {
        sendEvent({
          type: "progress",
          percent: 15,
          message: "Reading project context & page structure...",
        });

        const supabase = createAdminClient();
        const [{ data: project }, { data: existing }] = await Promise.all([
          supabase
            .from("projects")
            .select("id, name, industry, summary, brief")
            .eq("id", id)
            .maybeSingle(),
          supabase
            .from("project_walkthroughs")
            .select("enabled")
            .eq("project_id", id)
            .eq("url_path", urlPath)
            .eq("site_target", siteTarget)
            .maybeSingle(),
        ]);

        if (!project) {
          sendEvent({ type: "error", error: "Project not found." });
          controller.close();
          return;
        }

        const projectContext = [
          `Project Name: ${project.name}`,
          project.industry ? `Industry: ${project.industry}` : "",
          project.summary ? `Summary: ${project.summary}` : "",
          project.brief ? `Brief / Strategy:\n${String(project.brief).slice(0, 1800)}` : "",
        ]
          .filter(Boolean)
          .join("\n");

        const isHome = urlPath === "/";
        const hasVisibleHeaderMenu = elements.some(
          (el) =>
            el.role === "header" &&
            ((el.links?.length ?? 0) >= 2 ||
              (el.children ?? []).some((c) => c.kind === "menu-item")),
        );
        const shouldIncludeHeader =
          (typeof body.includeHeader === "boolean" ? body.includeHeader : isHome) &&
          hasVisibleHeaderMenu;
        const shouldIncludeVisualDirection =
          typeof body.includeVisualDirection === "boolean" ? body.includeVisualDirection : true;
        const hasVisibleFooter = elements.some((el) => el.role === "footer");
        const shouldIncludeFooter =
          (typeof body.includeFooter === "boolean" ? body.includeFooter : true) &&
          hasVisibleFooter;

        const filteredElements = elements.filter((el) => {
          if (el.role === "header" && !shouldIncludeHeader) return false;
          if (el.role === "footer" && !shouldIncludeFooter) return false;
          return true;
        });
        const elementsForPrompt = filteredElements.length > 0 ? filteredElements : elements;
        const elementsJson = JSON.stringify(elementsForPrompt.slice(0, 42), null, 2);
        const designProfileJson = body.designProfile ? JSON.stringify(body.designProfile, null, 2) : "";

        sendEvent({
          type: "progress",
          percent: 28,
          message: "Analysing UX, visuals & site structure...",
        });

        const headerInstruction = shouldIncludeHeader
          ? "HEADER INCLUDED: Follow this exact stop order: Stop 1 = Intro (short warm welcome ONLY), Stop 2 = Header & Site Architecture (proposed pages, subpages dropdown with `openSubmenu: true` where applicable, and header CTA), Stop 3 = Overall Page Strategy (its own full dedicated stop covering the 60% stat, 70% snapshot goal, sneak-peek overview, and customer journey)"
          : "HEADER SKIPPED (CRITICAL): DO NOT include a Header/Navigation stop — the header menu is either hidden on this page or turned off in settings. Follow this exact stop order: Stop 1 = Intro (short warm welcome ONLY), Stop 2 = Overall Page Strategy (its own full dedicated stop covering the 60% stat, 70% snapshot goal, sneak-peek overview, and customer journey — do NOT cut it brief!)";

        const visualDirectionInstruction = shouldIncludeVisualDirection
          ? `VISUAL DIRECTION INCLUDED: Right after Overall Page Strategy and BEFORE Hero Section, include a dedicated 'Overall Visual Direction & Micro-Animations' stop with \`specialMode: "visual-direction"\` (ALL other stops MUST have \`specialMode: null\`).${body.designProfile?.hasIntroVideo ? " INTRO VIDEO DETECTED (REQUIRED): Open this stop by explicitly pointing out the opening intro video that plays right before the Hero reveals, explaining how it captures attention, sets the brand mood, and builds anticipation before unveiling the page." : ""} Discuss the site's actual theme (light/dark), brand/accent colours, and heading/body fonts from Design Profile, and emphasize that we focus a lot on micro-animations and interactions so that the whole website feels like an immersive experience rather than a boring static website.`
          : "VISUAL DIRECTION SKIPPED: Do NOT include a Visual Direction showcase stop; set `specialMode: null` on ALL stops.";

        const footerInstruction = shouldIncludeFooter
          ? "FOOTER INCLUDED: End with a Footer stop describing ONLY the visible elements actually present in the extracted footer data (NEVER mention a quick navigation menu unless actual nav links appear inside `footer.links`!)."
          : "FOOTER SKIPPED (CRITICAL): DO NOT include a Footer stop — footer narration is turned off or no footer was detected. End cleanly on the Final CTA / last main section.";

        const userPrompt = `Generate a guided UX & UI walkthrough for this page following the exact Intro -> ${shouldIncludeHeader ? "Header -> " : ""}Overall Page Strategy -> ${shouldIncludeVisualDirection ? "Visual Direction -> " : ""}Hero -> 2nd Section -> ALL Remaining Sections -> Final CTA${shouldIncludeFooter ? " -> Footer" : ""} sequence in plain Malaysian English.

Page URL Path: ${urlPath} (${isHome ? "HOME PAGE" : "INNER PAGE"})
Page Title: ${body.pageTitle || project.name}
${headerInstruction}
${visualDirectionInstruction}
${footerInstruction}

Project Context:
${projectContext}

${designProfileJson ? `Extracted Visual Design Profile:\n${designProfileJson}\n\n` : ""}${guidanceNotes ? `Agency Guidance Notes:\n${guidanceNotes}\n` : ""}
Extracted Page Elements & Children (only visible elements, ordered top-to-bottom):
${elementsJson}

Reminder:
- COMPLETE COVERAGE RULE: Walk through EVERY major visible section in \`Extracted Page Elements & Children\` from top to bottom (including Testimonials, Partnership, Insights, FAQ, Final CTA, and Footer when enabled) — NEVER stop early or skip sections near the bottom!
- VISIBLE-ONLY RULE: Only mention elements, text, buttons, and links that visibly exist in \`Extracted Page Elements & Children\` above — NEVER invent or talk about hidden components or menus!
- Intro, Overall Page Strategy, ${shouldIncludeVisualDirection ? "Visual Direction, " : ""}and Hero MUST ALWAYS be separate dedicated stops (NEVER combine Intro with Overall Page Strategy, and NEVER combine Overall Page Strategy with Hero).
- Overall Page Strategy MUST include the full explanation (on Home: >60% visitors stay on home, snapshot showing at least 70% of what the business does and why it matters, sneak-peek overview of other pages, customer journey funnel).
- Discuss Services / Offerings / Products / sticky-stacking card sections as ONE single whole section — NEVER create separate stops for individual service cards.
- Order all stops strictly top-to-bottom by \`top\`.
- STRICT CUE RELEVANCE RULE: Only emit a cue when \`script\` explicitly names/explains that exact child component from THAT SAME section's \`children[]\`, with \`triggerPhrase\` copied verbatim from \`script\`. Leave \`cues: []\` for Intro, Overall Strategy, Visual Direction, or any section discussed at a high level without naming specific child elements — NEVER force filler or random cues!
- Every \`selector\` (on both stops and cues) MUST match a selector in \`elements\` or \`elements[].children\` verbatim.`;

        const result = await generateObject({
          model: openai("gpt-5.4-mini"),
          system: WALKTHROUGH_SYSTEM_PROMPT,
          prompt: userPrompt,
          schema: walkthroughScriptSchema,
          schemaName: "WebsiteGuidedWalkthrough",
          providerOptions: { openai: { reasoningEffort: "low" } },
        });

        const validSelectors = new Set<string>();
        const sectionChildSelectors = new Map<string, Set<string>>();
        const sectionChildKinds = new Map<string, Map<string, string>>();
        for (const el of elementsForPrompt) {
          validSelectors.add(el.selector);
          const childSet = new Set<string>();
          const kindMap = new Map<string, string>();
          for (const ch of el.children ?? []) {
            validSelectors.add(ch.selector);
            childSet.add(ch.selector);
            kindMap.set(ch.selector, ch.kind);
          }
          sectionChildSelectors.set(el.selector, childSet);
          sectionChildKinds.set(el.selector, kindMap);
        }
        const fallbackSelector = elementsForPrompt[0]?.selector || elements[0]?.selector || "body";
        const sortedGeneratedSteps = result.object.steps
          .slice()
          .sort((a, b) => a.order - b.order);

        const rawSteps = sortedGeneratedSteps.map((step, idx) => {
          const safeStepSelector = validSelectors.has(step.selector)
            ? step.selector
            : fallbackSelector;
          const allowedChildren = sectionChildSelectors.get(safeStepSelector) ?? new Set<string>();
          const childKinds = sectionChildKinds.get(safeStepSelector) ?? new Map<string, string>();
          const isVisualTour = step.specialMode === "visual-direction";
          const isCtaAllowedStop =
            /header|hero|cta|call to action|contact|book|enquir/i.test(step.title) ||
            idx >= sortedGeneratedSteps.length - 2;
          const cleanScript = step.script.trim();
          const scriptLower = cleanScript.toLowerCase();
          const safeCues = isVisualTour
            ? []
            : (step.cues ?? [])
                .filter((cue) => {
                  if (!allowedChildren.has(cue.selector)) return false;
                  const childKind = childKinds.get(cue.selector);
                  if (childKind === "cta" && !isCtaAllowedStop) return false;
                  const phrase = (cue.triggerPhrase || "").trim();
                  if (!phrase) return false;
                  return scriptLower.indexOf(phrase.toLowerCase()) >= 0;
                })
                .map((cue) => {
                  const phrase = (cue.triggerPhrase || "").trim();
                  const phraseIdx = scriptLower.indexOf(phrase.toLowerCase());
                  const computedRatio = Math.max(
                    0.06,
                    Math.min(0.92, phraseIdx / Math.max(1, cleanScript.length) - 0.02),
                  );
                  return {
                    atRatio: computedRatio,
                    selector: cue.selector,
                    label: (cue.label || step.title).trim().slice(0, 40),
                    triggerPhrase: phrase,
                    openSubmenu: Boolean(cue.openSubmenu),
                  };
                })
                .sort((a, b) => a.atRatio - b.atRatio);

          return {
            id: step.id?.trim() || `step-${idx + 1}`,
            order: idx + 1,
            title: step.title.trim(),
            selector: safeStepSelector,
            uxPrinciple: step.uxPrinciple.trim(),
            script: cleanScript,
            specialMode: isVisualTour ? ("visual-direction" as const) : null,
            cues: safeCues,
          };
        });

        const totalSteps = rawSteps.length;
        let completedVoice = 0;
        sendEvent({
          type: "progress",
          percent: 45,
          message: `Recording voice narration (0/${totalSteps})...`,
        });

        const pathSlug = urlPath.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "home";
        const stepsWithAudio: WalkthroughStep[] = await Promise.all(
          rawSteps.map(async (step, idx) => {
            const storagePath = `${id}/${siteTarget}-${pathSlug}/step-${idx + 1}.mp3`;
            const audioUrl = await synthesizeWalkthroughAudio({
              text: step.script,
              voice,
              storagePath,
              supabase,
            });
            completedVoice += 1;
            sendEvent({
              type: "progress",
              percent: 45 + Math.round((completedVoice / Math.max(1, totalSteps)) * 45),
              message: `Recording voice narration (${completedVoice}/${totalSteps})...`,
            });
            return {
              ...step,
              audioUrl,
            };
          }),
        );

        sendEvent({
          type: "progress",
          percent: 94,
          message: "Saving walkthrough...",
        });

        const { data: saved, error: saveError } = await supabase
          .from("project_walkthroughs")
          .upsert(
            {
              project_id: id,
              url_path: urlPath,
              site_target: siteTarget,
              enabled:
                typeof body.enableAfterGenerate === "boolean"
                  ? body.enableAfterGenerate
                  : existing
                    ? Boolean(existing.enabled)
                    : true,
              voice,
              guidance_notes: guidanceNotes,
              steps: stepsWithAudio,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "project_id,url_path,site_target" },
          )
          .select("*")
          .single();

        if (saveError || !saved) {
          sendEvent({
            type: "error",
            error: saveError?.message ?? "Failed to save generated walkthrough.",
          });
          controller.close();
          return;
        }

        sendEvent({
          type: "done",
          percent: 100,
          message: "Walkthrough ready!",
          walkthrough: mapWalkthroughRow(saved as Record<string, unknown>),
        });
        controller.close();
      } catch (error) {
        logServerError("walkthrough.generate.failed", error, { projectId: id, urlPath });
        sendEvent({
          type: "error",
          error: "Unable to generate walkthrough. Please try again.",
        });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
