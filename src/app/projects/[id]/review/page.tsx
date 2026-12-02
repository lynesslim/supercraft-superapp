import { notFound } from "next/navigation";
import VisualCommenter from "@/components/VisualCommenter";
import { requirePageRole } from "@/utils/auth";
import { createAdminClient } from "@/utils/supabase/server";

export const dynamic = "force-dynamic";

export default async function TeamProjectReviewPage(context: {
  params: Promise<{ id: string }>;
}) {
  await requirePageRole(["superadmin", "employee"]);

  const { id } = await context.params;
  const supabase = createAdminClient();

  const { data: project, error } = await supabase
    .from("projects")
    .select("id, name, embed_public_key, feedback_passcode, staging_base_url, live_site_url")
    .eq("id", id)
    .maybeSingle();

  if (error || !project) {
    notFound();
  }

  return (
    <VisualCommenter
      backHref={`/projects/${project.id}`}
      embedPublicKey={project.embed_public_key}
      feedbackPasscode={project.feedback_passcode || "1234"}
      liveUrl={project.live_site_url}
      mode="team"
      projectId={project.id}
      projectName={project.name || "Untitled Project"}
      stagingUrl={project.staging_base_url}
    />
  );
}
