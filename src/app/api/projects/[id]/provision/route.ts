import { NextResponse } from "next/server";
import { requireApiRole } from "@/utils/auth";
import { provisionAndNotifyProject } from "@/utils/provision-project";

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

  try {
    const result = await provisionAndNotifyProject(id, { includeWooCommerce });
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "WordPress provisioning failed.";
    if (message === "Project not found.") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    console.error("[projects/provision] Error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
