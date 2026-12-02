import { NextResponse, type NextRequest } from "next/server";
import { requireApiRole } from "@/utils/auth";
import { createAdminClient } from "@/utils/supabase/server";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const authError = await requireApiRole(["superadmin", "employee"]);
  if (authError) return authError;

  const { id: projectId } = await context.params;
  const supabase = createAdminClient();

  const { data: pins, error: pinsError } = await supabase
    .from("feedback")
    .select("id,selector,coordinates,comment_text,author,status,priority,url_path,created_at,image_urls,metadata")
    .eq("project_id", projectId)
    .order("created_at", { ascending: true });

  if (pinsError) {
    return NextResponse.json({ error: pinsError.message }, { status: 500 });
  }

  const pinIds = (pins ?? []).map((p) => p.id);
  const commentsByPin = new Map<
    string,
    Array<{
      id: string;
      feedbackId: string;
      body: string;
      authorType: string;
      authorName: string | null;
      createdAt: string;
    }>
  >();

  if (pinIds.length > 0) {
    const { data: comments, error: commentsError } = await supabase
      .from("feedback_comments")
      .select("id,feedback_id,body,author_type,author_name,created_at")
      .in("feedback_id", pinIds)
      .eq("is_internal", false)
      .order("created_at", { ascending: true });

    if (commentsError) {
      return NextResponse.json({ error: commentsError.message }, { status: 500 });
    }

    for (const c of comments ?? []) {
      const list = commentsByPin.get(c.feedback_id) ?? [];
      list.push({
        id: c.id,
        feedbackId: c.feedback_id,
        body: c.body,
        authorType: c.author_type,
        authorName: c.author_name ?? null,
        createdAt: c.created_at,
      });
      commentsByPin.set(c.feedback_id, list);
    }
  }

  const items = (pins ?? []).map((f) => ({
    id: f.id,
    selector: f.selector,
    coordinates: f.coordinates,
    commentText: f.comment_text,
    author: f.author,
    status: f.status,
    priority: f.priority,
    urlPath: f.url_path,
    createdAt: f.created_at,
    imageUrls: f.image_urls ?? [],
    metadata: (f.metadata as Record<string, unknown> | null) ?? {},
    comments: commentsByPin.get(f.id) ?? [],
  }));

  return NextResponse.json({ pins: items });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const authError = await requireApiRole(["superadmin", "employee"]);
  if (authError) return authError;

  const { id: projectId } = await context.params;
  const body = (await request.json()) as {
    feedbackId?: string;
    body?: string;
    authorName?: string;
  };

  if (!body.feedbackId || !body.body?.trim()) {
    return NextResponse.json(
      { error: "feedbackId and body are required." },
      { status: 400 },
    );
  }

  const supabase = createAdminClient();
  const { data: pin } = await supabase
    .from("feedback")
    .select("id")
    .eq("id", body.feedbackId)
    .eq("project_id", projectId)
    .maybeSingle();

  if (!pin) {
    return NextResponse.json({ error: "Feedback pin not found." }, { status: 404 });
  }

  const { data, error } = await supabase
    .from("feedback_comments")
    .insert({
      feedback_id: body.feedbackId,
      body: body.body.trim(),
      author_type: "agency",
      author_name: body.authorName?.trim() || "Supercraft Team",
      is_internal: false,
    })
    .select("id,feedback_id,body,author_type,author_name,created_at")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(
    {
      id: data.id,
      feedbackId: data.feedback_id,
      body: data.body,
      authorType: data.author_type,
      authorName: data.author_name ?? null,
      createdAt: data.created_at,
    },
    { status: 201 },
  );
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const authError = await requireApiRole(["superadmin", "employee"]);
  if (authError) return authError;

  const { id: projectId } = await context.params;
  const body = (await request.json()) as {
    feedbackId?: string;
    status?: string;
    priority?: string;
    feedbackPasscode?: string;
  };

  if (typeof body.feedbackPasscode === "string") {
    const nextPasscode = body.feedbackPasscode.trim();
    if (nextPasscode.length < 4 || nextPasscode.length > 12) {
      return NextResponse.json(
        { error: "Passcode must be 4 to 12 characters." },
        { status: 400 },
      );
    }

    const supabase = createAdminClient();
    const { data: updatedProj, error: projErr } = await supabase
      .from("projects")
      .update({ feedback_passcode: nextPasscode })
      .eq("id", projectId)
      .select("feedback_passcode")
      .single();

    if (projErr || !updatedProj) {
      return NextResponse.json(
        { error: projErr?.message || "Failed to update passcode." },
        { status: 500 },
      );
    }

    return NextResponse.json({ feedbackPasscode: updatedProj.feedback_passcode });
  }

  if (!body.feedbackId) {
    return NextResponse.json({ error: "feedbackId is required." }, { status: 400 });
  }

  const updates: Record<string, string> = {};
  if (body.status && ["open", "in_progress", "resolved"].includes(body.status)) {
    updates.status = body.status;
  }
  if (body.priority && ["low", "medium", "high"].includes(body.priority)) {
    updates.priority = body.priority;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No valid updates provided." }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("feedback")
    .update(updates)
    .eq("id", body.feedbackId)
    .eq("project_id", projectId)
    .select("id,status,priority")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const authError = await requireApiRole(["superadmin", "employee"]);
  if (authError) return authError;

  const { id: projectId } = await context.params;
  const feedbackId = new URL(request.url).searchParams.get("feedbackId");
  if (!feedbackId) {
    return NextResponse.json({ error: "feedbackId is required." }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { error } = await supabase
    .from("feedback")
    .delete()
    .eq("id", feedbackId)
    .eq("project_id", projectId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ deleted: true });
}
