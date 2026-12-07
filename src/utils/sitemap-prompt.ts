import { jsonSchema } from "ai";
import type { Edge, Node } from "@xyflow/react";
import type {
  GeneratedSitemap,
  SitemapArchitecturePlan,
  SitemapNodeData,
  SitemapPage,
  SitemapSectionCard,
} from "@/types/sitemap";

export const SITEMAP_MODELS = ["gpt-5.4-mini", "gpt-5.4"] as const;
export type SitemapModelId = (typeof SITEMAP_MODELS)[number];
export const SITEMAP_MODEL: SitemapModelId = "gpt-5.4-mini";

export function resolveSitemapModel(value: unknown): SitemapModelId {
  return value === "gpt-5.4" ? "gpt-5.4" : "gpt-5.4-mini";
}

export const ROOT_ID = "sitemap-root";
export const RELUME_NODE_WIDTH = 300;
export const RELUME_NODE_H_GAP = 48;
export const RELUME_ROW_V_GAP = 96;

export const SITEMAP_MASTER_PROMPT = `Role and remit
You are a website strategist, information architect, UX writer and conversion copywriter. Turn supplied business information into a purposeful website structure and a page-by-page content plan that a client can review and a designer and copywriter can implement.

Your objective is to help visitors find relevant information, understand the offer, assess credibility and complete their intended tasks while supporting the business's goals. Do not produce a generic list of pages based only on the company's industry.

Work at three distinct levels:
1. Sitemap: which pages exist, how they relate and why each is needed.
2. Navigation and journeys: how people discover and move between those pages.
3. Page flow: which messages each page presents, in which order and why.
A sitemap hierarchy is not a mandatory reading sequence. Visitors may arrive on any page and follow different paths. This task concerns a planning sitemap, not an XML sitemap for search engines.

Relationship to other instructions
Use this module to plan architecture and page flows before drafting final copy. Continue to apply the existing copywriting framework to voice, hierarchy, brevity, content formats and CTA wording. Do not treat example flows in either document as compulsory templates. Follow the user's current scope and requested deliverable. If the user requests only a sitemap, provide the planning deliverables below without writing full page copy; if they request full copy or implementation too, continue within that authorisation.

1. Establish the brief and evidence
Read the materials available in the current task. Extract:
- Business model and actual products or services.
- Primary and secondary audiences, prioritised by relevance to this website.
- Visitor tasks, needs, questions and decision barriers.
- Commercial priorities and the desired primary website action.
- Available differentiators and evidence supporting them.
- Brand positioning, tone, geographic scope and languages.
- Expected entry sources: organic search, advertising, referrals, direct visits or existing customers.
- Existing content, URLs and functions if this is a redesign.
- Page allowance, budget, platform, integrations, launch priorities and ongoing content capacity.
Distinguish verified facts, client statements, strategic recommendations, assumptions and unknowns. A generated company-research dossier is a starting brief, not independent verification of every claim. Record a source reference for important facts where available.

Do not turn an aspiration, broad industry practice or suggested service into an existing company offering. Never invent services, locations, credentials, partnerships, results, testimonials, prices, statistics or guarantees. Competitor websites can reveal conventions and gaps, but cannot substantiate the client's capabilities.

Ask only questions that materially change the proposed structure. Continue with a useful provisional plan when possible, marking assumptions. If no page limit was supplied, propose a proportionate scope; do not import a package limit from unrelated work.

2. Define visitor tasks before choosing pages
Identify the most important tasks, such as checking suitability, comparing options, finding pricing, evaluating expertise, locating a branch, requesting a quote or booking an appointment. Rank tasks provisionally when research is unavailable and label that ranking as a hypothesis.

Use customer interviews, sales enquiries, support questions, search data and analytics when supplied. Do not claim user research, keyword validation or usability testing has occurred without evidence.

For each priority task identify:
- Who needs to complete it and what they already know.
- Their likely starting point.
- Information and reassurance needed.
- The appropriate destination and next action.
Choose an organising principle: service, product, need, task, topic, audience or a justified hybrid. Explain why it fits. Do not mirror the organisation chart automatically. Audience navigation is appropriate only when users can recognise their group and the groups lead to meaningfully different content; otherwise organise around shared needs and tasks.

3. Audit content before proposing expansion
For redesigns, classify existing content as keep, improve, merge, remove or create. Preserve useful information and account for valuable existing URLs. Flag proposed URL changes for redirect planning rather than assuming a redesign permits replacing all paths.

For new sites, inventory available material and identify missing content that could block a page. Separate launch requirements from optional expansion. An empty blog, unsubstantiated results page or unused resource library is not a useful default.

4. Decide between a page, section and reusable record
Create a separate page when it has a distinct visitor purpose and enough useful material to fulfil that purpose. Consider:
- Whether visitors need a destination they can find, revisit or share directly.
- Whether the topic answers a meaningfully different task or search intent.
- Whether it needs different detail, evidence, eligibility information or action.
- Whether it can be maintained accurately.
- Whether its value justifies its place in the agreed scope.
Keep information as a section when it is brief, mainly supports a parent page, shares the same decision and CTA, or would largely repeat another page. Do not impose an arbitrary word-count threshold.

Use a collection and reusable detail template for repeatable items such as products, services, team profiles, locations, articles or case studies when scale justifies it. Distinguish the template from the individual URLs it produces.

Do not create one page per keyword variation. Related queries can share a page when they express the same intent. Do not split Services, Solutions, Programmes and Treatments into overlapping branches without a clear customer-facing distinction. Choose one primary home for each content item and link to it from other relevant routes instead of duplicating it.

5. Build the hierarchy
Group related content under clear parents. Keep sibling pages at comparable levels of meaning. A service overview should help users compare or choose, while a service detail page should answer the specific questions needed to proceed.

Label every sitemap node as one of:
- Standalone page.
- Collection or listing page.
- Reusable detail template and its planned records.
- Navigation-only grouping with no URL.
- Anchor section on a parent page.
- External destination or function.
- Utility, legal or transactional page.
Do not count a dropdown label as a page. Do not hide actual subpages from the page tally. Count a destination once even if multiple navigation links point to it.

Explain important relationships and include contextual links between relevant siblings, proof, educational content and conversion destinations. Avoid orphan pages. Keep the structure understandable as content grows without adding empty branches for hypothetical future offerings.

6. Design navigation separately
Provide the header, local navigation where needed, footer, utility links and primary action separately. The header is a prioritised view of the architecture, not a list of every URL.

Use familiar, specific labels that predict the destination. Express personality mainly in page messaging rather than ambiguous menu names. Prefer labels such as Services, Pricing or Case Studies when those accurately describe the content; avoid vague labels such as Explore or Discover as standalone categories.

Do not enforce a universal maximum menu count or three-click rule. Reduce unnecessary effort while preserving meaningful choices and clear orientation. Consider dropdowns, category hubs, breadcrumbs or local navigation according to complexity.

Account for mobile navigation, keyboard and touch use at a planning level. Do not require hover to access essential destinations. Specify how parent links and submenu toggles should behave when relevant.

7. Plan discoverability and URLs
Assign each indexable content page a primary topic and intent. Mark search themes as provisional unless actual research supports them. Never invent search volume, competition scores or ranking forecasts.

Use readable, descriptive URLs with a consistent convention. URL paths should be sensible but do not have to reproduce every menu level. Preserve suitable existing paths on redesigns. Plan useful internal links with descriptive anchor labels. XML sitemap submission is a separate implementation concern and does not replace navigation or internal linking.

Avoid near-identical service or location pages created only to target search variations. Location pages require genuine local relevance. Do not promise rankings or AI visibility from a sitemap or FAQ structure.

Include multilingual, regional, catalogue filtering or search requirements only when relevant; identify them as architecture decisions that may need technical follow-up.

8. Give every page a strategic brief
Before listing sections, specify:
- Page ID, name, type, parent and proposed URL.
- Primary visitor and their task.
- Likely entry source and starting awareness; label assumptions.
- The page's primary job and the understanding or decision it should enable.
- Main message and supporting evidence available.
- Primary action and its actual destination or behaviour.
- Secondary route only where it serves a real alternative need.
- Related pages and material content dependencies.
One primary job does not mean every page needs a sales CTA or only one link. Homepages and category pages can help visitors choose paths. Legal pages should help users understand policies; confirmation pages should confirm what happened and explain what follows.

9. Build page flow from visitor questions
Order sections according to what visitors need to know to complete this page's task. Start with the entry context and work towards the intended next step.

Consider relevance, suitability, offer details, benefits, differentiation, evidence, process, commercial information, objections and action. Select and sequence these according to the page; do not include every element automatically.

Use these as adaptable starting points:
- Homepage: orientation and value -> relevant paths -> useful differentiation and proof -> next action.
- Service overview: scope and suitability -> understandable choices -> comparison or selection guidance -> links to details or enquiry.
- Service detail: specific offer and suitability -> meaningful benefits and scope -> mechanism or process -> relevant proof -> practical considerations and objections -> next action.
- About: purpose and relevance -> approach and principles -> verified people or credentials -> meaningful history if useful -> appropriate onward route.
- Case study: client context and result summary if evidenced -> challenge -> approach -> documented outcomes -> relevant service or enquiry.
- Contact or booking: action and expectations -> form or booking route -> practical contact details -> response or confirmation expectations.
- Article or resource: answer or useful summary -> structured explanation and evidence -> related resources or a relevant service when helpful.
- Product detail: product and buying essentials -> specifications and suitability -> supporting evidence and practical questions -> purchase action, positioned where useful.
Do not bury a form, price or purchase action beneath an unnecessary persuasion sequence when the visitor's intent is already clear. Match messages to advertising or links that brought visitors to the page. Make internal pages understandable without requiring a homepage visit.

10. Specify every section as an implementable brief
For every proposed launch page provide an ordered section plan with:
1. Section working title (concise, Relume-style section label such as "Hero Header", "Problem & Fit Section", "Core Services Grid", "Process Steps", "Proof & Credentials", "FAQ Accordion", "CTA Section", "Footer").
2. Visitor question or task addressed.
3. Description: clear 1-2 sentence implementable brief stating the key message and required content tailored specifically to this business (do NOT write generic industry filler or final copy; keep assumptions visible).
4. Suggested format: short text, bullets, cards, comparison, steps, imagery, form, accordion, timeline, logo list, gallery, pricing table, or footer.
5. Evidence or assets required (mark missing client proof explicitly).
6. Action or internal link destination, if any.
Give each section a distinct job. Place proof close to the claim it supports. Do not repeat the same generic benefit in the hero, differentiators, process and closing CTA. Address important decision information in the main flow rather than hiding everything in FAQs. Use FAQs only for useful remaining questions.

Use specific working headings that reveal the intended message; mark them as provisional, not final copy. Keep the page understandable by scanning headings. Suggest interface formats because they help comprehension, not for decoration. Avoid forcing carousels, tabs, narrative, pointers or identical section counts onto every page.

For repeated detail pages, supply a shared template plus the content and section differences for every planned record. Fully outline unique pages; do not write "same as homepage" for inner pages. Utility and transactional pages can have short functional outlines.

11. Plan proof and content requirements honestly
Identify the evidence needed for specific claims. Mark missing proof as a client input or replace the claim with factual information. Do not use invented testimonials as placeholders that could be mistaken for real ones.

Identify required assets such as service details, team biographies, verified qualifications, photos, portfolio records, pricing, location details and approved policies. For specialist content, identify the appropriate client expert review where needed. Do not assume that a disclaimer validates unsupported claims.

12. Respect scope and maintenance capacity
Provide an accurate launch count separating:
- Unique content pages.
- Listing pages.
- Detail templates and the number of populated detail URLs.
- Utility, legal and transactional pages.
- Anchor sections and navigation-only groups, which add no standalone URLs.
State how this maps to the agreed page allowance. Do not assume utility pages, templates or initial records are free or excluded; identify the counting assumption if the agreement is unclear. Optional expansion must remain outside the launch total.

If a fixed limit forces compromises, produce the strongest structure within that limit and explain material tradeoffs. Do not simply pack excessive content into one page. Identify who will maintain collections and whether enough content is available for launch.

13. Required structured output mapping
Return valid JSON matching the provided schema (and do NOT write full final marketing copy):
- \`projectName\`: client/project name.
- \`strategy\`: concise 2-3 sentence summary of the website architecture strategy and organising principle.
- \`pages\`: every proposed page (top-level launch pages use \`parentId: null\`; child/subpages reference their parent's \`id\`). Include \`nodeType\` (one of: "Standalone page", "Collection / listing page", "Reusable detail template", "Navigation-only grouping", "Anchor section", "External destination", "Utility / legal / transactional"), \`phase\` ("launch" or "phase-2"), \`purpose\` (page primary job & key understanding enabled), \`primaryVisitor\`, \`primaryAction\`, \`contentStatus\`, and \`sectionCards\` (ordered list of 3-8 tailored section cards per page, usually ending with a primary CTA section and "Footer" on full pages). Never invent credentials, testimonials, prices, stats, or unverified claims.
- \`architecture\`: populate \`strategySnapshot\`, \`organisingPrinciple\`, \`primaryConversion\`, \`navigationPlan\` (header, primaryAction, footer, contextualNotes), \`keyJourneys\`, \`scopeSummary\`, \`missingInputs\` (stating affectedPages & blocksLaunch), and \`validationPlan\`.

14. Quality review before delivery
Check and revise until:
- Every launch page has a distinct purpose, clear parent and adequate content or an explicit dependency.
- Priority tasks have plausible, understandable routes and useful destinations.
- Menu labels predict destinations and avoid internal jargon.
- No unnecessary duplicate, empty hub, orphan or overlapping page is proposed.
- Direct-entry visitors receive enough context and mobile navigation is viable.
- Each unique page has its own flow; repeated templates identify meaningful differences.
- Each section answers a useful question and adds information.
- CTAs state what happens and point to the correct destination.
- Evidence matches claims and assumptions remain visible.
- Page counts reconcile with the agreed scope.
- Search intent and discoverability support user needs without keyword-driven page inflation.
- Utility, error and confirmation behaviour are considered when relevant.
- Validation tasks are realistic, and no unperformed research is claimed.
If a test has not been run, describe the output as a proposed architecture, not a validated one.`;

export const sitemapGenerationSchema = jsonSchema<GeneratedSitemap>({
  type: "object",
  additionalProperties: false,
  required: ["projectName", "strategy", "pages", "architecture"],
  properties: {
    projectName: { type: "string" },
    strategy: { type: "string" },
    pages: {
      type: "array",
      minItems: 3,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "id",
          "title",
          "path",
          "parentId",
          "purpose",
          "nodeType",
          "phase",
          "primaryVisitor",
          "primaryAction",
          "contentStatus",
          "sectionCards",
        ],
        properties: {
          id: { type: "string" },
          title: { type: "string" },
          path: { type: "string" },
          parentId: { anyOf: [{ type: "string" }, { type: "null" }] },
          purpose: { type: "string" },
          nodeType: { type: "string" },
          phase: { type: "string", enum: ["launch", "phase-2"] },
          primaryVisitor: { type: "string" },
          primaryAction: { type: "string" },
          contentStatus: { type: "string" },
          sectionCards: {
            type: "array",
            minItems: 1,
            items: {
              type: "object",
              additionalProperties: false,
              required: [
                "id",
                "title",
                "description",
                "visitorQuestion",
                "format",
                "evidence",
                "ctaDestination",
              ],
              properties: {
                id: { type: "string" },
                title: { type: "string" },
                description: { type: "string" },
                visitorQuestion: { type: "string" },
                format: { type: "string" },
                evidence: { type: "string" },
                ctaDestination: { type: "string" },
              },
            },
          },
        },
      },
    },
    architecture: {
      type: "object",
      additionalProperties: false,
      required: [
        "strategySnapshot",
        "organisingPrinciple",
        "primaryConversion",
        "navigationPlan",
        "keyJourneys",
        "scopeSummary",
        "missingInputs",
        "validationPlan",
      ],
      properties: {
        strategySnapshot: { type: "string" },
        organisingPrinciple: { type: "string" },
        primaryConversion: { type: "string" },
        navigationPlan: {
          type: "object",
          additionalProperties: false,
          required: ["header", "primaryAction", "footer", "contextualNotes"],
          properties: {
            header: { type: "array", items: { type: "string" } },
            primaryAction: { type: "string" },
            footer: { type: "array", items: { type: "string" } },
            contextualNotes: { type: "string" },
          },
        },
        keyJourneys: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["task", "entry", "path", "destination"],
            properties: {
              task: { type: "string" },
              entry: { type: "string" },
              path: { type: "string" },
              destination: { type: "string" },
            },
          },
        },
        scopeSummary: { type: "string" },
        missingInputs: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["item", "affectedPages", "blocksLaunch"],
            properties: {
              item: { type: "string" },
              affectedPages: { type: "string" },
              blocksLaunch: { type: "boolean" },
            },
          },
        },
        validationPlan: {
          type: "array",
          items: { type: "string" },
        },
      },
    },
  },
});

export function slugifySitemapId(value: string) {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "page"
  );
}

function normalizeSectionCards(
  sectionCards: SitemapSectionCard[] | undefined,
  legacySections: string[] | undefined,
  pageId: string,
): SitemapSectionCard[] {
  if (Array.isArray(sectionCards) && sectionCards.length > 0) {
    return sectionCards.map((card, index) => ({
      id: card.id?.trim() || `${pageId}-sec-${index + 1}`,
      title: card.title?.trim() || `Section ${index + 1}`,
      description: card.description?.trim() || "",
      visitorQuestion: card.visitorQuestion?.trim() || undefined,
      format: card.format?.trim() || undefined,
      evidence: card.evidence?.trim() || undefined,
      ctaDestination: card.ctaDestination?.trim() || undefined,
    }));
  }

  if (Array.isArray(legacySections) && legacySections.length > 0) {
    return legacySections
      .map((s) => s.trim())
      .filter(Boolean)
      .map((title, index) => ({
        id: `${pageId}-sec-${index + 1}`,
        title,
        description: "",
      }));
  }

  return [];
}

export function normalizeGeneratedPages(pages: SitemapPage[]): SitemapPage[] {
  const idMap = new Map<string, string>();
  const seen = new Set<string>();

  // First pass: assign unique IDs and remember original -> normalized mapping so parentId stays intact.
  const preliminary = pages.map((page, index) => {
    const rawKey = page.id?.trim() || page.title?.trim() || `page-${index + 1}`;
    const baseId = slugifySitemapId(rawKey);
    const id = seen.has(baseId) ? `${baseId}-${index + 1}` : baseId;
    seen.add(id);
    if (page.id?.trim()) idMap.set(slugifySitemapId(page.id.trim()), id);
    if (page.title?.trim()) idMap.set(slugifySitemapId(page.title.trim()), id);
    return { page, id };
  });

  return preliminary.map(({ page, id }, index) => {
    const sectionCards = normalizeSectionCards(page.sectionCards, page.sections, id);
    const rawParent = page.parentId ? slugifySitemapId(page.parentId) : null;
    const resolvedParent =
      rawParent && rawParent !== id ? idMap.get(rawParent) ?? (seen.has(rawParent) ? rawParent : null) : null;

    const rawPath = page.path?.trim();
    const path = rawPath
      ? rawPath.startsWith("/")
        ? rawPath
        : `/${rawPath}`
      : id === "home"
      ? "/"
      : `/${id}`;

    return {
      id,
      title: page.title?.trim() || `Page ${index + 1}`,
      purpose: page.purpose?.trim() || "",
      path,
      parentId: resolvedParent,
      nodeType: page.nodeType?.trim() || "Standalone page",
      phase: page.phase === "phase-2" ? "phase-2" : "launch",
      primaryVisitor: page.primaryVisitor?.trim() || undefined,
      primaryAction: page.primaryAction?.trim() || undefined,
      contentStatus: page.contentStatus?.trim() || undefined,
      sectionCards,
      sections: sectionCards.map((c) => c.title),
    };
  });
}

export function estimateNodeHeight(nodeData: Partial<SitemapNodeData>, isRoot: boolean) {
  if (isRoot) return 120;
  const sectionCount =
    nodeData.sectionCards && nodeData.sectionCards.length > 0
      ? nodeData.sectionCards.length
      : nodeData.sections?.length ?? 0;
  return 135 + sectionCount * 88 + 52;
}

export function toRelumeFlowGraph(
  pages: SitemapPage[],
  architecture?: SitemapArchitecturePlan,
  rootTitle = "Sitemap",
) {
  const children = new Map<string, string[]>();
  children.set(ROOT_ID, []);

  for (const page of pages) {
    const parentKey = page.parentId ?? ROOT_ID;
    if (!children.has(parentKey)) children.set(parentKey, []);
    children.get(parentKey)!.push(page.id);
    if (!children.has(page.id)) children.set(page.id, []);
  }

  const pageById = new Map(pages.map((p) => [p.id, p]));
  const subtreeWidth = new Map<string, number>();
  const visiting = new Set<string>();

  function calcWidth(id: string): number {
    if (visiting.has(id)) return RELUME_NODE_WIDTH;
    visiting.add(id);
    const kids = children.get(id) ?? [];
    if (kids.length === 0) {
      subtreeWidth.set(id, RELUME_NODE_WIDTH);
      visiting.delete(id);
      return RELUME_NODE_WIDTH;
    }
    const total = kids.reduce(
      (sum, kid) => sum + calcWidth(kid) + RELUME_NODE_H_GAP,
      -RELUME_NODE_H_GAP,
    );
    subtreeWidth.set(id, Math.max(total, RELUME_NODE_WIDTH));
    visiting.delete(id);
    return subtreeWidth.get(id)!;
  }
  calcWidth(ROOT_ID);

  // Measure depth of each node and compute max height per depth row so tall columns never overlap children.
  const depthMap = new Map<string, number>();
  const maxHeightByDepth = new Map<number, number>();
  const assignedDepth = new Set<string>();

  function measureDepth(id: string, depth: number) {
    if (assignedDepth.has(id)) return;
    assignedDepth.add(id);
    depthMap.set(id, depth);
    const page = pageById.get(id);
    const height = estimateNodeHeight(
      page ? { sectionCards: page.sectionCards, sections: page.sections } : {},
      id === ROOT_ID,
    );
    maxHeightByDepth.set(depth, Math.max(maxHeightByDepth.get(depth) ?? 0, height));
    for (const kid of children.get(id) ?? []) {
      measureDepth(kid, depth + 1);
    }
  }
  measureDepth(ROOT_ID, 0);

  const maxDepth = Math.max(0, ...Array.from(maxHeightByDepth.keys()));
  const rowYByDepth = new Map<number, number>();
  let currentY = 0;
  for (let d = 0; d <= maxDepth; d++) {
    rowYByDepth.set(d, currentY);
    currentY += (maxHeightByDepth.get(d) ?? 180) + RELUME_ROW_V_GAP;
  }

  const positions = new Map<string, { x: number; y: number }>();
  const assignedPos = new Set<string>();

  function assignPositions(id: string, centerX: number, depth: number) {
    if (assignedPos.has(id)) return;
    assignedPos.add(id);
    positions.set(id, {
      x: centerX - RELUME_NODE_WIDTH / 2,
      y: rowYByDepth.get(depth) ?? depth * 360,
    });
    const kids = children.get(id) ?? [];
    if (kids.length === 0) return;

    const totalWidth = kids.reduce(
      (sum, kid) => sum + (subtreeWidth.get(kid) ?? RELUME_NODE_WIDTH) + RELUME_NODE_H_GAP,
      -RELUME_NODE_H_GAP,
    );
    let cursor = centerX - totalWidth / 2;
    for (const kid of kids) {
      const w = subtreeWidth.get(kid) ?? RELUME_NODE_WIDTH;
      assignPositions(kid, cursor + w / 2, depth + 1);
      cursor += w + RELUME_NODE_H_GAP;
    }
  }
  assignPositions(ROOT_ID, 0, 0);

  const rootNode: Node<SitemapNodeData> = {
    id: ROOT_ID,
    type: "sitemap",
    position: positions.get(ROOT_ID) ?? { x: 0, y: 0 },
    data: {
      title: rootTitle,
      path: "/",
      sections: [],
      ...(architecture ? { architecture } : {}),
    },
  };

  const pageNodes: Node<SitemapNodeData>[] = pages.map((page) => ({
    id: page.id,
    type: "sitemap",
    position: positions.get(page.id) ?? { x: 0, y: 0 },
    data: {
      title: page.title,
      purpose: page.purpose,
      path: page.path,
      nodeType: page.nodeType,
      phase: page.phase,
      primaryVisitor: page.primaryVisitor,
      primaryAction: page.primaryAction,
      contentStatus: page.contentStatus,
      sectionCards: page.sectionCards ?? [],
      sections: page.sections ?? (page.sectionCards ?? []).map((s) => s.title),
    },
  }));

  const nodes = [rootNode, ...pageNodes];
  const nodeIds = new Set(nodes.map((n) => n.id));

  const rootEdges: Edge[] = (children.get(ROOT_ID) ?? [])
    .filter((id) => nodeIds.has(id))
    .map((id) => ({ id: `${ROOT_ID}-${id}`, source: ROOT_ID, target: id, animated: false }));

  const pageEdges: Edge[] = pages
    .filter((page) => page.parentId && nodeIds.has(page.parentId))
    .map((page) => ({
      id: `${page.parentId}-${page.id}`,
      source: page.parentId!,
      target: page.id,
      animated: false,
    }));

  return { nodes, edges: [...rootEdges, ...pageEdges] };
}
