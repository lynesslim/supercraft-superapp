import type { IndustryId, WebsiteReferenceItem } from "../types";

export const INDUSTRIES: { id: IndustryId; label: string; emoji: string; hint: string }[] = [
  { id: "tech-saas", label: "Tech & SaaS", emoji: "⚡", hint: "Software, AI, apps, IT" },
  { id: "fnb-hospitality", label: "F&B & Hospitality", emoji: "☕", hint: "Cafes, restaurants, hotels" },
  { id: "retail-ecommerce", label: "Retail & Products", emoji: "🛍️", hint: "Fashion, lifestyle, D2C" },
  { id: "corporate-b2b", label: "Corporate & B2B", emoji: "🏛️", hint: "Consulting, legal, finance" },
  { id: "real-estate", label: "Real Estate & Property", emoji: "🏗️", hint: "Developers, interior, architecture" },
  { id: "health-wellness", label: "Health & Wellness", emoji: "🌿", hint: "Clinics, fitness, beauty" },
  { id: "creative-agency", label: "Creative & Studio", emoji: "🎨", hint: "Design, media, events" },
  { id: "education", label: "Education & Training", emoji: "🎓", hint: "Courses, academies, coaching" },
  { id: "other", label: "Other Industry", emoji: "✨", hint: "Something unique" },
];

/**
 * Curated Website Reference Library (Placeholders).
 * To use real screenshots later:
 * 1. Drop images into `public/onboarding-references/` (e.g. `01-swiss-minimal.png`).
 * 2. Set `imageUrl: "/onboarding-references/01-swiss-minimal.png"` on each item.
 */
export const WEBSITE_REFERENCES: WebsiteReferenceItem[] = [
  {
    id: "ref-nordic-minimal",
    title: "Nordic Editorial",
    subtitle: "Airy whitespace, crisp serif headings, calm confidence",
    industries: ["creative-agency", "real-estate", "health-wellness", "universal"],
    tags: ["Minimal", "Editorial", "High Trust"],
    preview: {
      bg: "#f7f6f2",
      surface: "#ffffff",
      accent: "#1f2421",
      text: "#181a18",
      muted: "#6d726c",
      layout: "editorial",
      headline: "Spaces shaped by light & quiet craft.",
      cta: "Explore Works",
    },
  },
  {
    id: "ref-neon-saas",
    title: "Velocity Dark Tech",
    subtitle: "High-contrast dark mode, glowing accents, bento metrics",
    industries: ["tech-saas", "creative-agency", "universal"],
    tags: ["Modern", "Dark UI", "Bento Grid"],
    preview: {
      bg: "#0b0e14",
      surface: "#151a24",
      accent: "#6ee7b7",
      text: "#f8fafc",
      muted: "#94a3b8",
      layout: "bold-dark",
      headline: "Ship workflows 10x faster with AI.",
      cta: "Start Free",
    },
  },
  {
    id: "ref-warm-artisan",
    title: "Warm Artisan Table",
    subtitle: "Earthy tones, appetizing full-bleed framing, inviting flow",
    industries: ["fnb-hospitality", "health-wellness", "retail-ecommerce"],
    tags: ["Warm", "Organic", "Storytelling"],
    preview: {
      bg: "#fdf6ec",
      surface: "#f5e8d5",
      accent: "#b45309",
      text: "#2c1e12",
      muted: "#7c6350",
      layout: "split-hero",
      headline: "Small-batch roasts, poured fresh daily.",
      cta: "View Menu",
    },
  },
  {
    id: "ref-atelier-commerce",
    title: "Atelier Lookbook Shop",
    subtitle: "Clean product grid, effortless quick-add, boutique polish",
    industries: ["retail-ecommerce", "fnb-hospitality", "universal"],
    tags: ["E-commerce", "Lookbook", "Clean Grid"],
    preview: {
      bg: "#ffffff",
      surface: "#f4f4f5",
      accent: "#18181b",
      text: "#09090b",
      muted: "#71717a",
      layout: "grid-shop",
      headline: "Essential Objects — Season 04",
      cta: "Shop Collection",
    },
  },
  {
    id: "ref-executive-slate",
    title: "Executive Authority",
    subtitle: "Structured grid, deep navy & gold restraint, B2B credibility",
    industries: ["corporate-b2b", "real-estate", "education", "universal"],
    tags: ["Corporate", "Trustworthy", "Structured"],
    preview: {
      bg: "#0f172a",
      surface: "#1e293b",
      accent: "#e2b857",
      text: "#f8fafc",
      muted: "#94a3b8",
      layout: "split-hero",
      headline: "Advisory built for complex growth.",
      cta: "Book Consultation",
    },
  },
  {
    id: "ref-botanical-calm",
    title: "Botanical Sanctuary",
    subtitle: "Soft sage palette, rounded cards, serene booking flow",
    industries: ["health-wellness", "fnb-hospitality", "education"],
    tags: ["Calm", "Wellness", "Soft Curves"],
    preview: {
      bg: "#eef3ee",
      surface: "#ffffff",
      accent: "#3f624d",
      text: "#1c2b22",
      muted: "#5f7367",
      layout: "minimal-card",
      headline: "Restore balance with holistic care.",
      cta: "Book Session",
    },
  },
  {
    id: "ref-swiss-bento",
    title: "Modular Bento Studio",
    subtitle: "Sharp geometry, modular cards, punchy lime highlights",
    industries: ["tech-saas", "creative-agency", "education", "universal"],
    tags: ["Modular", "Vibrant", "Interactive"],
    preview: {
      bg: "#111310",
      surface: "#1a1d17",
      accent: "#a3b840",
      text: "#eef0e6",
      muted: "#8b9180",
      layout: "bento",
      headline: "Design systems that scale with you.",
      cta: "See Case Studies",
    },
  },
  {
    id: "ref-architectural-mono",
    title: "Monochrome Blueprint",
    subtitle: "Ultra-clean architectural lines, large typography, gallery feel",
    industries: ["real-estate", "creative-agency", "corporate-b2b"],
    tags: ["Architectural", "Monochrome", "Luxury"],
    preview: {
      bg: "#141414",
      surface: "#202020",
      accent: "#e5e5e5",
      text: "#fafafa",
      muted: "#a3a3a3",
      layout: "editorial",
      headline: "Timeless residences in the city core.",
      cta: "Private Viewing",
    },
  },
  {
    id: "ref-pop-d2c",
    title: "Playful D2C Pop",
    subtitle: "Energetic color blocks, bold badges, high-conversion product cards",
    industries: ["retail-ecommerce", "fnb-hospitality", "education"],
    tags: ["Playful", "High-Conversion", "Bold"],
    preview: {
      bg: "#fff7ed",
      surface: "#ffffff",
      accent: "#ea580c",
      text: "#1c1917",
      muted: "#78716c",
      layout: "grid-shop",
      headline: "Snacks that actually fuel your day.",
      cta: "Build Your Box",
    },
  },
  {
    id: "ref-clarity-academy",
    title: "Clarity Campus",
    subtitle: "Friendly blue-indigo palette, clear curriculum cards, social proof",
    industries: ["education", "corporate-b2b", "tech-saas", "universal"],
    tags: ["Friendly", "Clear", "Conversion"],
    preview: {
      bg: "#f8fafc",
      surface: "#ffffff",
      accent: "#2563eb",
      text: "#0f172a",
      muted: "#64748b",
      layout: "minimal-card",
      headline: "Master practical skills in 6 weeks.",
      cta: "Enroll Today",
    },
  },
  {
    id: "ref-obsidian-luxury",
    title: "Obsidian & Champagne",
    subtitle: "Moody luxury contrast, fine borders, bespoke concierge feel",
    industries: ["real-estate", "retail-ecommerce", "fnb-hospitality", "health-wellness"],
    tags: ["Luxury", "Moody", "Refined"],
    preview: {
      bg: "#0c0a09",
      surface: "#1c1917",
      accent: "#d6b27c",
      text: "#fafaf9",
      muted: "#a8a29e",
      layout: "bold-dark",
      headline: "Crafted for those who notice details.",
      cta: "Reserve Access",
    },
  },
  {
    id: "ref-clean-trust",
    title: "Clean Growth Partner",
    subtitle: "Crisp white canvas, emerald trust signals, frictionless lead capture",
    industries: ["corporate-b2b", "tech-saas", "health-wellness", "universal"],
    tags: ["Clean", "Lead-Gen", "Modern B2B"],
    preview: {
      bg: "#ffffff",
      surface: "#f1f5f9",
      accent: "#059669",
      text: "#0f172a",
      muted: "#475569",
      layout: "bento",
      headline: "Transparent pricing. Measurable ROI.",
      cta: "Get Proposal-Free Quote",
    },
  },
];

/**
 * Returns 8-10 curated references prioritized for the client's selected industry,
 * padded with universal styles so the deck always feels rich and tailored.
 */
export function getMatchedReferences(industry: IndustryId | ""): WebsiteReferenceItem[] {
  if (!industry || industry === "other") {
    return WEBSITE_REFERENCES.slice(0, 10);
  }

  const directMatches = WEBSITE_REFERENCES.filter((item) =>
    item.industries.includes(industry),
  );
  const universalFallbacks = WEBSITE_REFERENCES.filter(
    (item) => !item.industries.includes(industry) && item.industries.includes("universal"),
  );
  const remaining = WEBSITE_REFERENCES.filter(
    (item) => !item.industries.includes(industry) && !item.industries.includes("universal"),
  );

  return [...directMatches, ...universalFallbacks, ...remaining].slice(0, 9);
}
