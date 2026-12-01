import { provisionHostingerWordPressSite } from "@/utils/hostinger";
import { createAdminClient } from "@/utils/supabase/server";
import { notifySupercraftWebTeamSprint } from "@/utils/whatsapp";

export async function provisionAndNotifyProject(
  projectId: string,
  options: { includeWooCommerce?: boolean } = {},
) {
  const supabase = createAdminClient();
  const { data: project, error } = await supabase
    .from("projects")
    .select("id, name, embed_public_key, additional_details, brief")
    .eq("id", projectId)
    .single();

  if (error || !project) {
    throw new Error("Project not found.");
  }

  let includeWooCommerce = Boolean(options.includeWooCommerce);
  if (!includeWooCommerce && typeof project.brief === "string") {
    includeWooCommerce = /Website Type:\s*ecommerce/i.test(project.brief);
  }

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
    console.warn("[provisionAndNotifyProject] WhatsApp team notification failed:", waErr);
  }

  return {
    projectId: project.id,
    siteUrl: provisioned.siteUrl,
    wpAdminUrl: provisioned.wpAdminUrl,
    pluginResults: provisioned.pluginResults,
  };
}
