export type SitemapSectionCard = {
  id: string;
  title: string;
  description: string;
  visitorQuestion?: string;
  format?: string;
  evidence?: string;
  ctaDestination?: string;
};

export type SitemapArchitecturePlan = {
  strategySnapshot: string;
  organisingPrinciple?: string;
  primaryConversion?: string;
  navigationPlan: {
    header: string[];
    primaryAction: string;
    footer: string[];
    contextualNotes?: string;
  };
  keyJourneys: {
    task: string;
    entry: string;
    path: string;
    destination: string;
  }[];
  scopeSummary: string;
  missingInputs: {
    item: string;
    affectedPages: string;
    blocksLaunch: boolean;
  }[];
  validationPlan: string[];
};

export type SitemapPage = {
  id: string;
  title: string;
  purpose?: string;
  path: string;
  parentId?: string | null;
  sections?: string[];
  sectionCards?: SitemapSectionCard[];
  nodeType?: string;
  phase?: "launch" | "phase-2";
  primaryVisitor?: string;
  primaryAction?: string;
  contentStatus?: string;
};

export type GeneratedSitemap = {
  projectName: string;
  strategy: string;
  pages: SitemapPage[];
  architecture?: SitemapArchitecturePlan;
};

export type SitemapNodeData = {
  title: string;
  purpose?: string;
  path: string;
  sections?: string[];
  sectionCards?: SitemapSectionCard[];
  nodeType?: string;
  phase?: "launch" | "phase-2";
  primaryVisitor?: string;
  primaryAction?: string;
  contentStatus?: string;
  architecture?: SitemapArchitecturePlan;
};
