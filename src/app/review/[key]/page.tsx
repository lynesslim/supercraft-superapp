import { notFound } from "next/navigation";
import VisualCommenter from "@/components/VisualCommenter";
import { createAdminClient } from "@/utils/supabase/server";

export const dynamic = "force-dynamic";

export default async function PublicReviewPage(context: {
  params: Promise<{ key: string }>;
  searchParams: Promise<{ env?: string; path?: string }>;
}) {
  const { key } = await context.params;
  const { env, path } = await context.searchParams;
  const initialTarget = env === "staging" ? "staging" : env === "live" ? "live" : undefined;
  const trimmedPath = (path || "").trim();
  const initialPath =
    trimmedPath.startsWith("/") && !trimmedPath.startsWith("//") ? trimmedPath : "/";
  const supabase = createAdminClient();

  const { data: project, error } = await supabase
    .from("projects")
    .select("id, name, embed_public_key, feedback_passcode, staging_base_url, live_site_url")
    .eq("embed_public_key", key)
    .maybeSingle();

  if (error || !project) {
    notFound();
  }

  return (
    <VisualCommenter
      embedPublicKey={project.embed_public_key}
      feedbackPasscode={project.feedback_passcode || "1234"}
      initialPath={initialPath}
      initialTarget={initialTarget}
      liveUrl={project.live_site_url}
      mode="client"
      projectId={project.id}
      projectName={project.name || "Website Review"}
      stagingUrl={project.staging_base_url}
    />
  );
}
