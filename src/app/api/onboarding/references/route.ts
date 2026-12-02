import { NextResponse, type NextRequest } from "next/server";
import { getMatchedReferences } from "@/app/onboarding/data/references";
import type { IndustryId, WebsiteReferenceItem } from "@/app/onboarding/types";
import { createAdminClient } from "@/utils/supabase/server";

export const runtime = "nodejs";

const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const MAX_CACHED_ITEMS = 50;

const PRESET_KEYWORDS: Record<IndustryId, string> = {
  "tech-saas": "saas tech software",
  "fnb-hospitality": "restaurant cafe hospitality",
  "retail-ecommerce": "boutique ecommerce brand",
  "corporate-b2b": "corporate consulting agency",
  "real-estate": "luxury real estate architecture",
  "health-wellness": "wellness clinic spa",
  "creative-agency": "creative studio portfolio",
  education: "online academy education",
  other: "modern brand",
};

interface SerpApiImageResult {
  position?: number;
  title?: string;
  source?: string;
  link?: string;
  original?: string;
  thumbnail?: string;
  original_width?: number;
  original_height?: number;
}

function cleanKeywordText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s&-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function distillVisualKeyword(
  industry: IndustryId | "",
  detailsRaw: string,
): Promise<string> {
  const details = cleanKeywordText(detailsRaw);
  const preset = industry && industry in PRESET_KEYWORDS ? PRESET_KEYWORDS[industry] : "modern brand";

  if (!details) return preset;

  const words = details.split(" ").filter(Boolean);
  if (words.length <= 3) {
    return words.join(" ");
  }

  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        signal: AbortSignal.timeout(3000),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0,
          max_tokens: 18,
          messages: [
            {
              role: "system",
              content:
                "Extract a clean 2 to 3 word visual industry/niche search phrase for finding website design inspiration (e.g. 'aesthetic dental clinic', 'solar energy company', 'matcha skincare shop'). Return ONLY the 2-3 words, no quotes or punctuation.",
            },
            {
              role: "user",
              content: `Preset: ${preset}\nDetails: ${detailsRaw.slice(0, 260)}`,
            },
          ],
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const extracted = cleanKeywordText(json.choices?.[0]?.message?.content || "");
        if (extracted && extracted.split(" ").length <= 5) {
          return extracted;
        }
      }
    } catch {
      // Fall back to deterministic keyword extraction
    }
  }

  return words.slice(0, 3).join(" ");
}

function cleanTitle(rawTitle: string | undefined, fallbackKeyword: string, index: number): string {
  if (!rawTitle) return `${fallbackKeyword} Style #${index + 1}`;
  const cleaned = rawTitle
    .replace(/\s+on\s+dribbble.*$/i, "")
    .replace(/\s+by\s+[^|-]+$/i, "")
    .replace(/\s*[|\-–—]\s*(dribbble|pinterest).*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return `${fallbackKeyword} Style #${index + 1}`;
  return cleaned.length > 56 ? `${cleaned.slice(0, 53).trim()}...` : cleaned;
}

function mapSerpResultsToItems(
  results: SerpApiImageResult[],
  keyword: string,
  industry: IndustryId | "",
): WebsiteReferenceItem[] {
  const seen = new Set<string>();
  const items: WebsiteReferenceItem[] = [];

  for (let i = 0; i < results.length && items.length < MAX_CACHED_ITEMS; i++) {
    const r = results[i];
    const original = (r.original || "").trim();
    const thumbnail = (r.thumbnail || "").trim();
    const primaryUrl = original.startsWith("http") ? original : thumbnail;
    if (!primaryUrl || !primaryUrl.startsWith("http")) continue;
    if (seen.has(primaryUrl)) continue;

    const w = Number(r.original_width || 0);
    const h = Number(r.original_height || 0);
    // Filter out tiny icons or ultra-tall mobile-only / infographic strips
    if (w > 0 && h > 0) {
      if (w < 380 || h < 240) continue;
      if (h / w > 1.85) continue;
    }

    seen.add(primaryUrl);

    const sourceLabel =
      r.source?.toLowerCase().includes("pinterest") || (r.link || "").includes("pinterest.")
        ? "Pinterest"
        : r.source?.toLowerCase().includes("dribbble") || (r.link || "").includes("dribbble.")
          ? "Dribbble"
          : r.source || "Web Design";

    const slugKey = keyword.replace(/\s+/g, "-").slice(0, 24);
    items.push({
      id: `serp-${slugKey}-${items.length + 1}`,
      title: cleanTitle(r.title, keyword, items.length),
      subtitle: `${sourceLabel} · ${keyword}`,
      industries: industry ? [industry] : ["universal"],
      tags: [sourceLabel, keyword],
      imageUrl: primaryUrl,
      thumbnailUrl: thumbnail.startsWith("http") ? thumbnail : undefined,
      source: sourceLabel,
      sourceUrl: r.link?.startsWith("http") ? r.link : undefined,
      preview: {
        bg: "#151713",
        surface: "#1e221b",
        accent: "#a3b840",
        text: "#f3f4ec",
        muted: "#9ca3af",
        layout: "editorial",
        headline: cleanTitle(r.title, keyword, items.length),
        cta: "Explore",
      },
    });
  }

  return items;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const industryParam = (searchParams.get("industry") || "").trim() as IndustryId | "";
  const detailsParam = (searchParams.get("details") || "").trim();
  const offset = Math.max(0, Number(searchParams.get("offset") || "0") || 0);
  const limit = Math.min(20, Math.max(1, Number(searchParams.get("limit") || "10") || 10));

  const keyword = await distillVisualKeyword(industryParam, detailsParam);
  const serpApiKey = process.env.SERPAPI_API_KEY?.trim();

  if (!serpApiKey) {
    const fallback = getMatchedReferences(industryParam);
    return NextResponse.json({
      keyword,
      source: "fallback",
      items: fallback.slice(offset, offset + limit),
      total: fallback.length,
      hasMore: offset + limit < fallback.length,
    });
  }

  const supabase = createAdminClient();

  try {
    // 1. Check 30-day Supabase cache
    const { data: cached } = await supabase
      .from("onboarding_reference_cache")
      .select("items, updated_at")
      .eq("keyword", keyword)
      .maybeSingle();

    if (cached && Array.isArray(cached.items) && cached.items.length > 0) {
      const updatedMs = new Date(cached.updated_at).getTime();
      if (!Number.isNaN(updatedMs) && Date.now() - updatedMs < CACHE_TTL_MS) {
        const allItems = cached.items as WebsiteReferenceItem[];
        return NextResponse.json({
          keyword,
          source: "cache",
          items: allItems.slice(offset, offset + limit),
          total: allItems.length,
          hasMore: offset + limit < allItems.length,
        });
      }
    }

    // 2. Fetch fresh results from SerpAPI Google Images (Pinterest + Dribbble)
    const query = `(site:pinterest.com OR site:dribbble.com) "${keyword}" website homepage design ui`;
    const serpUrl = `https://serpapi.com/search.json?engine=google_images&q=${encodeURIComponent(query)}&api_key=${encodeURIComponent(serpApiKey)}`;
    const serpRes = await fetch(serpUrl, { signal: AbortSignal.timeout(12000) });

    if (!serpRes.ok) {
      throw new Error(`SerpAPI returned ${serpRes.status}`);
    }

    const serpJson = (await serpRes.json()) as {
      images_results?: SerpApiImageResult[];
      error?: string;
    };
    if (serpJson.error) {
      throw new Error(serpJson.error);
    }

    let mapped = mapSerpResultsToItems(serpJson.images_results ?? [], keyword, industryParam);

    // If quoted niche was too narrow (< 6 results), retry once without quotes
    if (mapped.length < 6) {
      const broadQuery = `(site:pinterest.com OR site:dribbble.com) ${keyword} website design ui`;
      const broadUrl = `https://serpapi.com/search.json?engine=google_images&q=${encodeURIComponent(broadQuery)}&api_key=${encodeURIComponent(serpApiKey)}`;
      const broadRes = await fetch(broadUrl, { signal: AbortSignal.timeout(12000) });
      if (broadRes.ok) {
        const broadJson = (await broadRes.json()) as { images_results?: SerpApiImageResult[] };
        const broadMapped = mapSerpResultsToItems(
          broadJson.images_results ?? [],
          keyword,
          industryParam,
        );
        if (broadMapped.length > mapped.length) {
          mapped = broadMapped;
        }
      }
    }

    if (mapped.length === 0) {
      const fallback = getMatchedReferences(industryParam);
      return NextResponse.json({
        keyword,
        source: "fallback",
        items: fallback.slice(offset, offset + limit),
        total: fallback.length,
        hasMore: offset + limit < fallback.length,
      });
    }

    // 3. Upsert all filtered items into Supabase cache
    await supabase.from("onboarding_reference_cache").upsert(
      {
        keyword,
        items: mapped,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "keyword" },
    );

    return NextResponse.json({
      keyword,
      source: "serpapi",
      items: mapped.slice(offset, offset + limit),
      total: mapped.length,
      hasMore: offset + limit < mapped.length,
    });
  } catch (err) {
    console.warn("[onboarding/references] Falling back to static references:", err);
    const fallback = getMatchedReferences(industryParam);
    return NextResponse.json({
      keyword,
      source: "fallback",
      items: fallback.slice(offset, offset + limit),
      total: fallback.length,
      hasMore: offset + limit < fallback.length,
    });
  }
}
