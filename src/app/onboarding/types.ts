export type IndustryId =
  | "tech-saas"
  | "fnb-hospitality"
  | "retail-ecommerce"
  | "corporate-b2b"
  | "real-estate"
  | "health-wellness"
  | "creative-agency"
  | "education"
  | "other";

export type WebsiteType = "non-ecommerce" | "ecommerce";

export interface UploadedMaterial {
  id: string;
  name: string;
  size: number;
  type: string;
  dataUrl?: string;
}

export interface ReferenceLinkItem {
  id: string;
  url: string;
  note?: string;
}

export interface VibeSlidersState {
  classicToModern: number; // 0 (Classic) - 100 (Modern)
  playfulToFormal: number; // 0 (Playful) - 100 (Formal)
  minimalToRich: number; // 0 (Minimal) - 100 (Rich)
}

export interface LikedReferenceSnapshot {
  id: string;
  title: string;
  imageUrl?: string;
  source?: string;
  sourceUrl?: string;
}

export interface OnboardingData {
  companyName: string;
  industry: IndustryId | "";
  industryDetails: string;
  hasOnlinePresence: boolean | null;
  websiteUrl: string;
  websitePainPoints?: string[];
  websiteFeedback?: string;
  socialLinks: string;
  hasMaterials: boolean | null;
  materialsLink: string;
  uploadedFiles: UploadedMaterial[];
  logoFiles?: UploadedMaterial[];
  logoLink?: string;
  businessSummary: string;
  websiteType: WebsiteType | "";
  primaryGoal: string;
  ownsDomain: boolean | null;
  existingDomain: string;
  domainChoices: [string, string, string];
  suggestDomain: boolean;
  integrations: string[];
  likedReferenceIds: string[];
  likedReferences?: LikedReferenceSnapshot[];
  passedReferenceIds: string[];
  vibeSliders: VibeSlidersState;
  referenceLinks: ReferenceLinkItem[];
  contactChannel: string;
}

export interface WebsiteReferenceItem {
  id: string;
  title: string;
  subtitle: string;
  industries: (IndustryId | "universal")[];
  tags: string[];
  imageUrl?: string;
  thumbnailUrl?: string;
  source?: string;
  sourceUrl?: string;
  preview: {
    bg: string;
    surface: string;
    accent: string;
    text: string;
    muted: string;
    layout: "editorial" | "split-hero" | "grid-shop" | "bold-dark" | "minimal-card" | "bento";
    headline: string;
    cta: string;
  };
}
