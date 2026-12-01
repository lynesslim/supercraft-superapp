import { NextResponse } from "next/server";
import { requireApiRole } from "@/utils/auth";
import { provisionHostingerWordPressSite } from "@/utils/hostinger";
import { createAdminClient } from "@/utils/supabase/server";
import { notifySupercraftWebTeamSprint } from "@/utils/whatsapp";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const internalSecret = request.headers.get("x-provision-secret");
  const expectedSecret = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  const isInternalCall = Boolean(expectedSecret && internalSecret === expectedSecret);
  if (!isInternalCall) {
    const authError = await requireApiRole(["superadmin", "employee"]);
    if (authError) return authError;
  }

  let includeWooCommerce = false;
  try {
    const body = (await request.json()) as { includeWooCommerce?: boolean };
    includeWooCommerce = Boolean(body?.includeWooCommerce);
  } catch {
    // Optional JSON body
  }

  const supabase = createAdminClient();
  const { data: project, error } = await supabase
    .from("projects")
    .select("id, name, embed_public_key, additional_details, brief")
    .eq("id", id)
    .single();

  if (error || !project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  if (!includeWooCommerce && typeof project.brief === "string") {
    includeWooCommerce = /Website Type:\s*ecommerce/i.test(project.brief);
  }

  try {
    const provisioned = await provisionHostingerWordPressSite({
      siteTitle: project.name,
      embedPublicKey: project.embed_public_key,
      includeWooCommerce,
    });

    const wpNotes = [
      `WP Admin: ${provisioned.wpAdminUrl}`,
      `WP User: ${provisioned.adminUsername}`,
      `WP Pass: ${provisioned.adminPassword}`,
    ].join("\n");

    const updatedDetails = project.additional_details
      ? `${wpNotes}\n${project.additional_details}`
      : wpNotes;

    await supabase
      .from("projects")
      .update({
        staging_base_url: provisioned.siteUrl,
        additional_details: updatedDetails,
      })
      .eq("id", project.id);

    const websiteTypeLabel = includeWooCommerce ? "E-commerce Store" : "Company / Service Site";
    try {
      await notifySupercraftWebTeamSprint({
        companyName: project.name,
        websiteType: websiteTypeLabel,
        siteUrl: provisioned.siteUrl,
      });
    } catch (waErr) {
      console.warn("[projects/provision] WhatsApp team notification failed:", waErr);
    }

    return NextResponse.json({
      success: true,
      projectId: project.id,
      siteUrl: provisioned.siteUrl,
      wpAdminUrl: provisioned.wpAdminUrl,
      pluginResults: provisioned.pluginResults,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "WordPress provisioning failed.";
    console.error("[projects/provision] Error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
