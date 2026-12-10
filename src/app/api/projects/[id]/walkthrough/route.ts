import { NextResponse } from "next/server";
import { requireApiRole } from "@/utils/auth";
import { rateLimitByRequest } from "@/utils/rate-limit";
import { createAdminClient } from "@/utils/supabase/server";
import {
  mapWalkthroughRow,
  normalizeWalkthroughPath,
  resolveWalkthroughVoice,
  synthesizeWalkthroughAudio,
  type WalkthroughStep,
} from "@/utils/walkthrough-prompt";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authError = await requireApiRole(["superadmin", "employee"]);
  if (authError) return authError;

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const urlPath = normalizeWalkthroughPath(searchParams.get("path"));
  const siteTarget = searchParams.get("target") === "live" ? "live" : "staging";

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("project_walkthroughs")
    .select("*")
    .eq("project_id", id)
    .eq("url_path", urlPath)
    .eq("site_target", siteTarget)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    walkthrough: data ? mapWalkthroughRow(data as Record<string, unknown>) : null,
  });
}

type PatchWalkthroughBody = {
  urlPath?: string;
  siteTarget?: "staging" | "live";
  enabled?: boolean;
  voice?: string;
  guidanceNotes?: string;
  steps?: WalkthroughStep[];
  resynthesizeAudio?: boolean;
};

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authError = await requireApiRole(["superadmin", "employee"]);
  if (authError) return authError;
  const limited = rateLimitByRequest(request, "walkthrough:patch", {
    limit: 60,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const { id } = await context.params;
  let body: PatchWalkthroughBody;
  try {
    body = (await request.json()) as PatchWalkthroughBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const urlPath = normalizeWalkthroughPath(body.urlPath);
  const siteTarget = body.siteTarget === "live" ? "live" : "staging";
  const supabase = createAdminClient();

  const { data: existing } = await supabase
    .from("project_walkthroughs")
    .select("*")
    .eq("project_id", id)
    .eq("url_path", urlPath)
    .eq("site_target", siteTarget)
    .maybeSingle();

  const nextVoice = resolveWalkthroughVoice(
    body.voice ?? (existing as Record<string, unknown> | null)?.voice,
  );
  let nextSteps: WalkthroughStep[] = Array.isArray(body.steps)
    ? body.steps
    : existing
      ? mapWalkthroughRow(existing as Record<string, unknown>).steps
      : [];

  if (body.resynthesizeAudio && nextSteps.length > 0) {
    const pathSlug = urlPath.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "home";
    nextSteps = await Promise.all(
      nextSteps.map(async (step, idx) => {
        const storagePath = `${id}/${siteTarget}-${pathSlug}/step-${idx + 1}.mp3`;
        const audioUrl = await synthesizeWalkthroughAudio({
          text: step.script,
          voice: nextVoice,
          storagePath,
          supabase,
        });
        return {
          ...step,
          order: idx + 1,
          audioUrl: audioUrl ?? step.audioUrl ?? null,
        };
      }),
    );
  }

  const payload = {
    project_id: id,
    url_path: urlPath,
    site_target: siteTarget,
    enabled:
      typeof body.enabled === "boolean"
        ? body.enabled
        : Boolean((existing as Record<string, unknown> | null)?.enabled),
    voice: nextVoice,
    guidance_notes:
      typeof body.guidanceNotes === "string"
        ? body.guidanceNotes
        : ((existing as Record<string, unknown> | null)?.guidance_notes as string | null) ?? "",
    steps: nextSteps,
    updated_at: new Date().toISOString(),
  };

  const { data: saved, error } = await supabase
    .from("project_walkthroughs")
    .upsert(payload, { onConflict: "project_id,url_path,site_target" })
    .select("*")
    .single();

  if (error || !saved) {
    return NextResponse.json({ error: error?.message ?? "Unable to save walkthrough." }, { status: 500 });
  }

  return NextResponse.json({
    walkthrough: mapWalkthroughRow(saved as Record<string, unknown>),
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authError = await requireApiRole(["superadmin", "employee"]);
  if (authError) return authError;
  const limited = rateLimitByRequest(request, "walkthrough:delete", {
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const urlPath = normalizeWalkthroughPath(searchParams.get("path"));
  const siteTarget = searchParams.get("target") === "live" ? "live" : "staging";
  const supabase = createAdminClient();

  const { error } = await supabase
    .from("project_walkthroughs")
    .delete()
    .eq("project_id", id)
    .eq("url_path", urlPath)
    .eq("site_target", siteTarget);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const pathSlug = urlPath.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "home";
  const folder = `${id}/${siteTarget}-${pathSlug}`;
  const { data: files } = await supabase.storage.from("walkthrough-audio").list(folder, { limit: 100 });
  if (files && files.length > 0) {
    const paths = files.map((f) => `${folder}/${f.name}`);
    await supabase.storage.from("walkthrough-audio").remove(paths);
  }

  return NextResponse.json({ deleted: true });
}
