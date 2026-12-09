import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/server";
import { mapWalkthroughRow, normalizeWalkthroughPath } from "@/utils/walkthrough-prompt";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const embedKey = searchParams.get("key")?.trim();
  const urlPath = normalizeWalkthroughPath(searchParams.get("path"));
  const siteTarget = searchParams.get("target") === "live" ? "live" : "staging";

  if (!embedKey) {
    return NextResponse.json({ error: "Missing review key." }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { data: project } = await supabase
    .from("projects")
    .select("id")
    .eq("embed_public_key", embedKey)
    .maybeSingle();

  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const { data: row } = await supabase
    .from("project_walkthroughs")
    .select("*")
    .eq("project_id", project.id)
    .eq("url_path", urlPath)
    .eq("site_target", siteTarget)
    .eq("enabled", true)
    .maybeSingle();

  return NextResponse.json({
    walkthrough: row ? mapWalkthroughRow(row as Record<string, unknown>) : null,
  });
}
