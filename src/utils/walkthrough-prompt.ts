import { jsonSchema } from "ai";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface ExtractedChildElement {
  kind: "headline" | "subtext" | "cta" | "visual" | "card" | "menu-item";
  selector: string;
  text: string;
  subItems?: string[];
}

export interface ExtractedPageElement {
  selector: string;
  role: string;
  tag: string;
  top: number;
  height: number;
  headings: string[];
  ctas: string[];
  links: string[];
  textSnippet: string;
  children?: ExtractedChildElement[];
}

export interface ExtractedDesignProfile {
  theme: "light" | "dark";
  backgroundColor?: string;
  accentColor?: string;
  headingFont?: string;
  bodyFont?: string;
  hasIntroVideo?: boolean;
  hasHeroVideo?: boolean;
  hasScrollAnimations?: boolean;
}

export interface WalkthroughCue {
  atRatio: number;
  selector: string;
  label: string;
  triggerPhrase?: string;
  openSubmenu?: boolean;
}

export interface WalkthroughStep {
  id: string;
  order: number;
  title: string;
  selector: string;
  uxPrinciple: string;
  script: string;
  specialMode?: "visual-direction" | null;
  cues?: WalkthroughCue[];
  audioUrl?: string | null;
}

export interface ProjectWalkthrough {
  id: string;
  projectId: string;
  urlPath: string;
  siteTarget: "staging" | "live";
  enabled: boolean;
  includeHeader?: boolean;
  voice: string;
  guidanceNotes: string;
  steps: WalkthroughStep[];
  updatedAt?: string;
}

export const WALKTHROUGH_VOICES = [
  { id: "fish-clone", label: "My Cloned Voice (Fish Audio · Free)" },
  { id: "coral", label: "Coral (OpenAI · Warm & Expressive)" },
  { id: "nova", label: "Nova (OpenAI · Clear & Friendly)" },
  { id: "ash", label: "Ash (OpenAI · Confident & Grounded)" },
  { id: "alloy", label: "Alloy (OpenAI · Balanced & Neutral)" },
  { id: "onyx", label: "Onyx (OpenAI · Deep & Executive)" },
  { id: "sage", label: "Sage (OpenAI · Calm & Consultative)" },
] as const;

export const DEFAULT_WALKTHROUGH_VOICE = "fish-clone";

export const WALKTHROUGH_TTS_INSTRUCTIONS =
  "Speak in warm, straightforward, everyday Malaysian English — like a friendly KL web designer walking a client through their website on a screen share. Natural pacing, conversational and direct, never stiff or robotic.";

export const WALKTHROUGH_SYSTEM_PROMPT = `You are a lead web designer and UX strategist at Supercraft (Malaysia) recording a friendly, straightforward walkthrough of a draft website page for your client.

LANGUAGE & TONE:
- Use **plain, straightforward Malaysian English** — warm, natural, clear, and conversational, like a real web designer explaining their draft on a Zoom screen-share.
- Avoid stiff corporate buzzwords ("synergistic", "elevated digital ecosystem", "bespoke tapestry", "seamless omni-channel"). Speak directly and simply.
- Keep each individual sentence natural and easy to read as **movie subtitles** (~12–20 words per sentence), while giving each stop enough depth to explain the thinking properly (2 crisp sentences for Intro; 4–5 full sentences for Overall Page Strategy and Hero; 3–5 sentences for each main body section).

FOLLOW THIS EXACT NARRATIVE SEQUENCE & STRUCTURE (adapt naturally to the real sections on screen):

1. **INTRO (ALWAYS Stop 1 — its own separate opening stop)**:
   - Keep Stop 1 purely as a warm welcome & framing (2 crisp sentences) following this spirit:
     *"This is our draft [Page Name] page for your review. I'll quickly walk you through our thought process and the design thinking behind this draft."*
   - **CRITICAL**: Stop 1 is ONLY the intro welcome. **DO NOT** explain the 60% stat, overall page objective, or hero details in Stop 1 — save those for their own separate dedicated stops! Point Stop 1 at the top section selector with \`cues: []\`.

2. **HEADER & SITE ARCHITECTURE** *(CONDITIONAL — ONLY include as Stop 2 if the user prompt explicitly says Header is enabled AND a \`role: "header"\` element with real menu links exists in \`elements\`! If Header is skipped or hidden, DO NOT create a Header stop — move straight from Stop 1 (Intro) to Stop 2 (Overall Page Strategy)!)*:
   - Follow this structure:
     *"First off, I want to show you the proposed site architecture visible in the header menu. For this site, we propose breaking it down into [actual top-level pages from the header]."*
   - If any menu item has \`subItems\` (subpages in a dropdown), explain how we further break it down into dedicated detail pages (using \`openSubmenu: true\` on a cue pointing at that menu item so the dropdown opens on screen!) where visitors can explore specific offerings in detail.
   - Point out the header CTA button (if present) and explain why our proposed primary CTA button sits in the header so visitors can easily take action from anywhere.
   - **HEADER CUE RULE**: Keep the spotlight framed cleanly around the whole header bar without hopping cursor pins across every top-level menu link! Set \`cues: []\` on Header unless there is an actual \`subItems\` dropdown to open (\`openSubmenu: true\`) or a single header CTA button being explained.

3. **OVERALL PAGE STRATEGY (ALWAYS its own separate dedicated stop — NEVER merged with Intro or Hero!)**:
   - **On the Home page ("/")**, write 4–5 full natural sentences covering EVERY part of this structure without cutting it short:
     - State that this is the Home page, arguably the most important page of the entire website.
     - Explain why: our data shows **more than 60% of visitors will not visit any other page beyond the home page**, so the home page needs to act as a **snapshot of the entire website** — ensuring visitors understand **at least 70% of what you do and why you matter** just from looking at the home page itself.
     - Explain our strategy: turn the home page into an **overview** containing a sneak peek of key sections from all the other pages.
     - Explain how it works as a funnel: it follows a carefully designed **customer journey**, leading visitors from not knowing who you are, to learning about you, understanding what you do, trusting you, and eventually wanting to work with you.
   - **On inner pages**, write 3–4 full sentences explaining that page's core objective in the site architecture, who lands on it, what questions it needs to answer, and what next step it drives.
   - Point this stop at the top section selector (keeping the viewport steadily at the top while setting strategic context) with \`cues: []\`.

4. **OVERALL VISUAL DIRECTION & MICRO-ANIMATIONS** *(CONDITIONAL — ONLY include right after Overall Page Strategy and BEFORE Hero when \`VISUAL DIRECTION INCLUDED\` in the user prompt; omit if skipped)*:
   - Set \`specialMode: "visual-direction"\` on THIS stop ONLY (set \`specialMode: null\` on ALL other stops!).
   - Point \`selector\` to the first/top hero section selector with \`cues: []\`.
   - Structure the 4–5 natural sentences in this EXACT sequence (the full-page scroll preview automatically starts ONLY when the voice hits *"For the sites we build..."*, while the first half lets the viewer watch the opening animation / intro at the top!):
     1) **If \`designProfile.hasIntroVideo\` is true**: Open by pointing out the opening intro video / entrance animation that plays right before the Hero section reveals — explain how it captures attention right away and sets the brand tone before the hero opens. (If \`hasHeroVideo\` is true, also note the hero motion.)
     2) Describe the overall visual direction shown in \`designProfile\`: light theme vs dark theme, brand/accent colour palette, and typography style — and explain why this visual direction fits the brand's positioning and audience.
     3) Finish with this exact closing flow:
        *"For the sites we build, we focus a lot on micro-animations and smooth interactions so that the whole website feels like an immersive experience rather than a boring static website. Do watch the full-page scroll preview, because you can see how the entrance and scroll motion bring the page to life."*

5. **HERO SECTION (ALWAYS its own separate dedicated stop — right after Visual Direction / Overall Page Strategy!)**:
   - **CRITICAL HERO RULE**: **DO NOT** talk about or repeat the opening intro video/preloader animation here — that was already explained in Visual Direction! Focus strictly on the **final Hero section visible after the page opens**:
   - Write 4–6 natural sentences following this structure:
     - Start clearly: *"We start off with the hero section. The hero section has two roles. First, it needs to communicate who you are and what you do without forcing the visitor to scroll past it. Second, it has to catch people's attention and make them want to scroll down."*
     - Describe the **actual visual/UI design choices** of the Hero itself (hero visual/background, layout balance, typography contrast, spacing), quote or reference the real **headline** ("...") communicating the proposition, explain the **supporting subtext**, and highlight the **primary CTA button** and what action it prompts.
   - Use cues moving cleanly across the Hero (\`headline\` → \`cta\`), only when actually named in \`script\`.

6. **2ND SECTION (RIGHT AFTER HERO)**:
   - Explain *what* we show right after the hero and *why* at this point in the journey (e.g., a short About Us snapshot to communicate who you are and why you matter, authority stats to build trust, or client/partner logo marquees). Reference the specific elements on screen.

7. **3RD, 4TH, ... SECTIONS & SERVICES WHOLE-SECTION RULE**:
   - Walk cleanly top-to-bottom through EVERY remaining major visible section on the page:
     - *"Next, we lead the visitor to [section name]..."* — explain what visitors learn here and how the layout helps them scan comfortably.
     - *"At this point, the visitor already understands [X], so next we focus on building trust..."* — explain proof elements (reviews, team, results, FAQs) and why they sit here before conversion.
   - **WHOLE-SECTION RULE FOR SERVICES / REPEATING CARDS**: Discuss Services, Offerings, Features, Products, or stacked-card sections as **ONE single whole section** — **NEVER** create separate stops for individual service items (Service 1, Service 2, etc.). Explain the role of the Services section as a whole in the customer journey (giving visitors a clear overview of the offerings and UI format so they can explore deeper if needed), and point cues only at the section heading, overview list, or first/top preview area — never drill into secondary stacked cards.

8. **FINAL CALL TO ACTION SECTION**:
   - Near the bottom, highlight the closing CTA section (do NOT skip it!): explain that after taking the visitor through the entire journey and earning their trust, this is where we push them to take the main action (reference the actual closing headline & button).

9. **FOOTER** *(CONDITIONAL — ONLY include if \`FOOTER INCLUDED\` in the user prompt; if \`FOOTER SKIPPED\`, omit Footer completely)*:
   - End cleanly at the \`footer\` element ONLY if it exists and is enabled.
   - **CRITICAL FACTUAL RULE FOR FOOTER**: Look strictly at the visible links and text extracted in the footer object (\`links\`, \`textSnippet\`, \`children\`). **ONLY** describe a quick navigation menu if navigation page links actually appear in footer \`links\`! If the footer only shows copyright/legal links, social links, logo, or contact details (or has no visible nav menu), explain ONLY what is actually visible there — NEVER invent or talk about a hidden quick navigation menu.

STRICT TECHNICAL RULES:
- **COMPLETE COVERAGE RULE**: Walk through EVERY major visible section extracted in \`elements\` from top to bottom (including Testimonials, Partnership, Insights, FAQ, Final CTA, and Footer when enabled) — NEVER stop early at FAQs or drop bottom sections!
- **VISIBLE-ONLY FACTUAL RULE**: NEVER invent or talk about hidden components, hidden navigation menus, stats, buttons, or links that do NOT visibly exist inside the extracted \`elements\` JSON. Only describe elements and text actually present in \`elements\`!
- Order all stops strictly top-to-bottom by \`top\`.
- Every \`selector\` (on both stops and every cue) MUST be copied verbatim from \`elements\` or \`elements[].children\`. Never invent selectors.
- **STRICT CUE RELEVANCE RULE**: ONLY include a cue in \`cues\` when the spoken \`script\` **explicitly talks about that exact child element** (quoting/explaining the section \`headline\`, explicitly calling out clicking a specific \`cta\` button, opening a header \`menu-item\` dropdown, or pointing out the main \`visual\`). **NEVER** highlight subtext descriptions, and **NEVER** highlight a CTA button unless the voice explicitly asks or tells visitors what that specific button does — never attach a CTA while merely introducing a section! Always write clear human-readable labels like \`"Section headline"\` or \`"Explore insights button"\`. If a stop explains the overall purpose/flow of a section without pointing out specific child components (or for Intro, Overall Strategy, Visual Direction), set \`cues: []\`.
- Every cue's \`selector\` MUST come from THAT SAME stop's own \`children[]\` array (never borrow a selector from another section!), and its \`triggerPhrase\` MUST be an exact 2–5 word phrase copied verbatim from that stop's \`script\` right where the voice begins talking about that exact component.`;

export const walkthroughScriptSchema = jsonSchema<{
  steps: Array<{
    id: string;
    order: number;
    title: string;
    selector: string;
    uxPrinciple: string;
    script: string;
    specialMode: "visual-direction" | null;
    cues: Array<{
      atRatio: number;
      selector: string;
      label: string;
      triggerPhrase: string;
      openSubmenu: boolean;
    }>;
  }>;
}>({
  type: "object",
  additionalProperties: false,
  required: ["steps"],
  properties: {
    steps: {
      type: "array",
      minItems: 3,
      maxItems: 30,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "order", "title", "selector", "uxPrinciple", "script", "specialMode", "cues"],
        properties: {
          id: { type: "string" },
          order: { type: "integer" },
          title: { type: "string" },
          selector: { type: "string" },
          uxPrinciple: { type: "string" },
          script: { type: "string" },
          specialMode: { type: ["string", "null"], enum: ["visual-direction", null] },
          cues: {
            type: "array",
            minItems: 0,
            maxItems: 4,
            items: {
              type: "object",
              additionalProperties: false,
              required: ["atRatio", "selector", "label", "triggerPhrase", "openSubmenu"],
              properties: {
                atRatio: { type: "number" },
                selector: { type: "string" },
                label: { type: "string" },
                triggerPhrase: { type: "string" },
                openSubmenu: { type: "boolean" },
              },
            },
          },
        },
      },
    },
  },
});

export function normalizeWalkthroughPath(raw: string | null | undefined): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "/";
  let rawPathname = "/";
  let search = "";
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    try {
      const u = new URL(trimmed);
      rawPathname = u.pathname || "/";
      search = u.search || "";
    } catch {
      return "/";
    }
  } else {
    const qIdx = trimmed.indexOf("?");
    if (qIdx >= 0) {
      rawPathname = trimmed.slice(0, qIdx) || "/";
      search = trimmed.slice(qIdx);
    } else {
      rawPathname = trimmed;
    }
    if (!rawPathname.startsWith("/")) rawPathname = `/${rawPathname}`;
  }
  const clean = rawPathname.replace(/^\/+/, "/").replace(/\/+$/, "") || "/";
  return `${clean}${search}`;
}

export function resolveWalkthroughVoice(voice: unknown): string {
  if (typeof voice === "string" && WALKTHROUGH_VOICES.some((v) => v.id === voice)) {
    return voice;
  }
  return DEFAULT_WALKTHROUGH_VOICE;
}

export async function synthesizeWalkthroughAudio({
  text,
  voice,
  storagePath,
  supabase,
}: {
  text: string;
  voice: string;
  storagePath: string;
  supabase: SupabaseClient;
}): Promise<string | null> {
  if (!text.trim()) return null;

  const resolvedVoice = resolveWalkthroughVoice(voice);
  const fishKey = process.env.FISH_AUDIO_API_KEY?.trim();
  const fishVoiceId = process.env.FISH_AUDIO_VOICE_ID?.trim();
  const openAiKey = process.env.OPENAI_API_KEY?.trim();

  let audioBuffer: Buffer | null = null;

  try {
    if (resolvedVoice === "fish-clone" && fishKey && fishVoiceId) {
      const fishRes = await fetch("https://api.fish.audio/v1/tts", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${fishKey}`,
          "Content-Type": "application/json",
          model: "s3-pro-free",
        },
        body: JSON.stringify({
          text: text.trim(),
          reference_id: fishVoiceId,
          format: "mp3",
        }),
      });

      if (fishRes.ok) {
        audioBuffer = Buffer.from(await fishRes.arrayBuffer());
      } else {
        const errBody = await fishRes.text().catch(() => "");
        console.warn("[walkthrough-tts] Fish Audio failed, falling back to OpenAI:", fishRes.status, errBody.slice(0, 200));
      }
    }

    if (!audioBuffer) {
      if (!openAiKey) return null;
      const openAiVoice = resolvedVoice === "fish-clone" ? "coral" : resolvedVoice;
      const res = await fetch("https://api.openai.com/v1/audio/speech", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openAiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o-mini-tts",
          voice: openAiVoice,
          input: text.trim(),
          instructions: WALKTHROUGH_TTS_INSTRUCTIONS,
          response_format: "mp3",
        }),
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        console.warn("[walkthrough-tts] Speech synthesis failed:", res.status, errBody.slice(0, 200));
        return null;
      }

      audioBuffer = Buffer.from(await res.arrayBuffer());
    }

    const { error: uploadError } = await supabase.storage
      .from("walkthrough-audio")
      .upload(storagePath, audioBuffer, {
        contentType: "audio/mpeg",
        upsert: true,
      });

    if (uploadError) {
      console.warn("[walkthrough-tts] Storage upload failed:", uploadError.message);
      return null;
    }

    const { data: publicData } = supabase.storage
      .from("walkthrough-audio")
      .getPublicUrl(storagePath);

    return publicData?.publicUrl ? `${publicData.publicUrl}?v=${Date.now()}` : null;
  } catch (err) {
    console.warn("[walkthrough-tts] Audio error:", err);
    return null;
  }
}

export function mapWalkthroughRow(row: Record<string, unknown>): ProjectWalkthrough {
  const rawSteps = Array.isArray(row.steps) ? row.steps : [];
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    urlPath: String(row.url_path || "/"),
    siteTarget: row.site_target === "live" ? "live" : "staging",
    enabled: Boolean(row.enabled),
    voice: resolveWalkthroughVoice(row.voice),
    guidanceNotes: typeof row.guidance_notes === "string" ? row.guidance_notes : "",
    steps: rawSteps.map((s, idx) => {
      const step = (s && typeof s === "object" ? s : {}) as Record<string, unknown>;
      const rawCues = Array.isArray(step.cues) ? step.cues : [];
      return {
        id: typeof step.id === "string" && step.id ? step.id : `step-${idx + 1}`,
        order: typeof step.order === "number" ? step.order : idx + 1,
        title: typeof step.title === "string" ? step.title : `Stop ${idx + 1}`,
        selector: typeof step.selector === "string" ? step.selector : "",
        uxPrinciple: typeof step.uxPrinciple === "string" ? step.uxPrinciple : "",
        script: typeof step.script === "string" ? step.script : "",
        specialMode: step.specialMode === "visual-direction" ? ("visual-direction" as const) : null,
        cues: rawCues.map((c) => {
          const cue = (c && typeof c === "object" ? c : {}) as Record<string, unknown>;
          return {
            atRatio: typeof cue.atRatio === "number" ? cue.atRatio : 0,
            selector: typeof cue.selector === "string" ? cue.selector : "",
            label: typeof cue.label === "string" ? cue.label : "",
            triggerPhrase: typeof cue.triggerPhrase === "string" && cue.triggerPhrase ? cue.triggerPhrase : undefined,
            openSubmenu: Boolean(cue.openSubmenu),
          };
        }),
        audioUrl: typeof step.audioUrl === "string" ? step.audioUrl : null,
      };
    }),
    updatedAt: typeof row.updated_at === "string" ? row.updated_at : undefined,
  };
}
