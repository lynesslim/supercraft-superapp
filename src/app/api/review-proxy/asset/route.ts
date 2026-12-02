import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/utils/supabase/server";

export const runtime = "nodejs";

const MAX_IMAGE_BYTES = 6 * 1024 * 1024; // 6 MB

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower === "::1" ||
    lower === "[::1]" ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal")
  ) {
    return true;
  }

  // Strip IPv6 brackets if present
  const bare = lower.startsWith("[") && lower.endsWith("]") ? lower.slice(1, -1) : lower;
  if (bare.startsWith("fe80:") || bare.startsWith("fc") || bare.startsWith("fd")) {
    return true;
  }

  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(bare);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }

  return false;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const embedKey = searchParams.get("key")?.trim();
  const rawUrl = searchParams.get("url")?.trim();

  if (!embedKey || !rawUrl) {
    return NextResponse.json({ error: "key and url are required." }, { status: 400 });
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: "Invalid url." }, { status: 400 });
  }

  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    return NextResponse.json({ error: "Unsupported url protocol." }, { status: 400 });
  }

  if (isPrivateOrBlockedHost(parsedUrl.hostname)) {
    return NextResponse.json({ error: "Blocked host." }, { status: 403 });
  }

  const supabase = createAdminClient();
  const { data: project, error } = await supabase
    .from("projects")
    .select("id")
    .eq("embed_public_key", embedKey)
    .maybeSingle();

  if (error || !project) {
    return NextResponse.json({ error: "Invalid embed key." }, { status: 401 });
  }

  try {
    const upstream = await fetch(parsedUrl.toString(), {
      signal: AbortSignal.timeout(5000),
      redirect: "follow",
      headers: {
        "User-Agent": "Supercraft-VisualReview/1.0",
        Accept: "image/*,*/*;q=0.8",
      },
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Upstream returned ${upstream.status}` },
        { status: upstream.status },
      );
    }

    // Re-check final redirected host for SSRF safety
    if (upstream.url) {
      try {
        const finalUrl = new URL(upstream.url);
        if (
          (finalUrl.protocol !== "http:" && finalUrl.protocol !== "https:") ||
          isPrivateOrBlockedHost(finalUrl.hostname)
        ) {
          return NextResponse.json({ error: "Blocked redirect target." }, { status: 403 });
        }
      } catch {
        // Ignore URL parse edge case
      }
    }

    const contentType = upstream.headers.get("content-type") || "";
    const mime = contentType.split(";")[0].trim().toLowerCase();
    if (!mime.startsWith("image/")) {
      return NextResponse.json({ error: "Target is not an image." }, { status: 415 });
    }

    const declaredLength = Number(upstream.headers.get("content-length") || "0");
    if (declaredLength > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: "Image exceeds 6 MB limit." }, { status: 413 });
    }

    const buf = await upstream.arrayBuffer();
    if (buf.byteLength > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: "Image exceeds 6 MB limit." }, { status: 413 });
    }

    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=3600",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: "Failed to fetch image.", details: String(err) },
      { status: 502 },
    );
  }
}
