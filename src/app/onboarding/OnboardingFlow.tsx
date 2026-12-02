"use client";

import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  FileText,
  Globe,
  Link2,
  Loader2,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PageBreaker from "./components/PageBreaker";
import ConfettiBurst from "./components/ConfettiBurst";
import TinderSwipeDeck from "./components/TinderSwipeDeck";
import VibeSliders from "./components/VibeSliders";
import { INDUSTRIES, WEBSITE_REFERENCES, getMatchedReferences } from "./data/references";
import type {
  LikedReferenceSnapshot,
  OnboardingData,
  UploadedMaterial,
  WebsiteReferenceItem,
} from "./types";

const STORAGE_KEY = "supercraft_waas_onboarding_draft_v1";

const INITIAL_DATA: OnboardingData = {
  companyName: "",
  industry: "",
  industryDetails: "",
  hasOnlinePresence: null,
  websiteUrl: "",
  socialLinks: "",
  hasMaterials: null,
  materialsLink: "",
  uploadedFiles: [],
  businessSummary: "",
  websiteType: "",
  primaryGoal: "",
  ownsDomain: null,
  existingDomain: "",
  domainChoices: ["", "", ""],
  suggestDomain: false,
  integrations: [],
  likedReferenceIds: [],
  passedReferenceIds: [],
  vibeSliders: {
    classicToModern: 65,
    playfulToFormal: 50,
    minimalToRich: 35,
  },
  referenceLinks: [{ id: "link-1", url: "", note: "" }],
  contactChannel: "",
};

type StepId =
  | "q1-company"
  | "q2-industry"
  | "q3-presence"
  | "break-1"
  | "q4-materials"
  | "q5-summary"
  | "q6-type-goal"
  | "break-2"
  | "q7-domain"
  | "q8-tinder"
  | "break-3"
  | "q9-vibe"
  | "q10-links"
  | "complete";

const STEPS: StepId[] = [
  "q1-company",
  "q2-industry",
  "q3-presence",
  "break-1",
  "q4-materials",
  "q5-summary",
  "q6-type-goal",
  "break-2",
  "q7-domain",
  "q8-tinder",
  "break-3",
  "q9-vibe",
  "q10-links",
];

const QUESTION_STEPS = STEPS.filter((s) => s.startsWith("q"));

const NON_ECOMMERCE_GOALS = [
  { id: "Book a call / consultation", label: "Book a call / consultation" },
  { id: "Request a quote", label: "Request a quote" },
  { id: "Message on WhatsApp", label: "Message on WhatsApp" },
  { id: "Showcase portfolio & credibility", label: "Showcase portfolio & credibility" },
  { id: "Capture leads / newsletter signups", label: "Capture leads / newsletter signups" },
];

const ECOMMERCE_GOALS = [
  { id: "Direct online checkout (Add to Cart & Pay)", label: "Direct online checkout (Add to Cart & Pay)" },
  { id: "Bulk / wholesale orders & inquiries", label: "Bulk / wholesale orders & inquiries" },
  { id: "Browse catalog & order via WhatsApp", label: "Browse catalog & order via WhatsApp" },
  { id: "Subscriptions / recurring orders", label: "Subscriptions / recurring orders" },
  { id: "Product launches & seasonal drops", label: "Product launches & seasonal drops" },
];

const INTEGRATIONS = [
  "WhatsApp Chat",
  "Google Analytics",
  "Meta / TikTok Pixel",
  "Booking / Calendar",
  "Newsletter / CRM",
  "Multi-language",
];

const SUBMIT_STATUS_STEPS = [
  "Saving your brand brief...",
  "Packaging your design references...",
  "Generating your onboarding PDF...",
  "Setting up your project workspace...",
  "Finalizing everything for our design team...",
];

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function OnboardingFlow() {
  const [data, setData] = useState<OnboardingData>(INITIAL_DATA);
  const [stepIndex, setStepIndex] = useState(0);
  const [isComplete, setIsComplete] = useState(false);
  const [submissionId, setSubmissionId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitProgress, setSubmitProgress] = useState(0);
  const [submitStatusIdx, setSubmitStatusIdx] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSubmitting) {
      setSubmitProgress(0);
      setSubmitStatusIdx(0);
      return;
    }
    setSubmitProgress(14);
    const progressTimer = window.setInterval(() => {
      setSubmitProgress((prev) => {
        if (prev >= 92) return prev;
        const step = prev < 50 ? 7 : prev < 75 ? 4 : 1.5;
        return Math.min(92, Number((prev + step).toFixed(1)));
      });
    }, 450);
    const statusTimer = window.setInterval(() => {
      setSubmitStatusIdx((prev) => Math.min(SUBMIT_STATUS_STEPS.length - 1, prev + 1));
    }, 1900);
    return () => {
      window.clearInterval(progressTimer);
      window.clearInterval(statusTimer);
    };
  }, [isSubmitting]);
  const [transitionKey, setTransitionKey] = useState(0);
  const [hydrated, setHydrated] = useState(false);

  // Restore draft from localStorage
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as Partial<OnboardingData>;
          setData((prev) => ({ ...prev, ...parsed }));
        }
      } catch {
        // Ignore invalid localStorage
      }
      setHydrated(true);
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  // Auto-save draft
  useEffect(() => {
    if (!hydrated || isComplete) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore quota errors
    }
  }, [data, hydrated, isComplete]);

  const currentStep = STEPS[stepIndex];
  const isBreaker = currentStep.startsWith("break-");

  const currentQuestionNumber = useMemo(() => {
    if (isBreaker) {
      const prevQuestions = STEPS.slice(0, stepIndex).filter((s) => s.startsWith("q")).length;
      return prevQuestions;
    }
    return QUESTION_STEPS.indexOf(currentStep) + 1;
  }, [currentStep, isBreaker, stepIndex]);

  const progressPercent = useMemo(() => {
    if (isComplete) return 100;
    return Math.round(((stepIndex + 1) / STEPS.length) * 100);
  }, [isComplete, stepIndex]);

  const matchedReferences = useMemo(
    () => getMatchedReferences(data.industry),
    [data.industry],
  );

  // Dynamic Pinterest + Dribbble design references with swipe-at-8 prefetching
  const [dynamicRefs, setDynamicRefs] = useState<WebsiteReferenceItem[]>([]);
  const [refsLoading, setRefsLoading] = useState(false);
  const [refsLoadingMore, setRefsLoadingMore] = useState(false);
  const [refsHasMore, setRefsHasMore] = useState(false);
  const fetchedQueryKeyRef = useRef<string>("");
  const loadingMoreRef = useRef(false);

  const refsQueryKey = `${data.industry}::${data.industryDetails.trim().toLowerCase()}`;
  const shouldPrefetchRefs = stepIndex >= 2;

  // Prefetch initial 10 references right after Q2 (Industry) so Q8 opens instantaneously
  useEffect(() => {
    if (!hydrated || !shouldPrefetchRefs) return;
    if (!data.industry && !data.industryDetails.trim()) return;
    if (fetchedQueryKeyRef.current === refsQueryKey) return;

    let cancelled = false;
    fetchedQueryKeyRef.current = refsQueryKey;
    setRefsLoading(true);
    setDynamicRefs([]);
    setRefsHasMore(false);

    const params = new URLSearchParams({
      industry: data.industry || "",
      details: data.industryDetails.trim(),
      offset: "0",
      limit: "10",
    });

    fetch(`/api/onboarding/references?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { items?: WebsiteReferenceItem[]; hasMore?: boolean } | null) => {
        if (cancelled) return;
        if (json && Array.isArray(json.items) && json.items.length > 0) {
          setDynamicRefs(json.items);
          setRefsHasMore(Boolean(json.hasMore));
        } else {
          setDynamicRefs([]);
          setRefsHasMore(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDynamicRefs([]);
          setRefsHasMore(false);
        }
      })
      .finally(() => {
        if (!cancelled) setRefsLoading(false);
      });

    return () => {
      cancelled = true;
      if (fetchedQueryKeyRef.current === refsQueryKey) {
        fetchedQueryKeyRef.current = "";
      }
    };
  }, [data.industry, data.industryDetails, hydrated, refsQueryKey, shouldPrefetchRefs]);

  // When user reaches card #8 (2 remaining in current batch), silently prefetch next 10
  useEffect(() => {
    if (currentStep !== "q8-tinder") return;
    if (!refsHasMore || loadingMoreRef.current || refsLoading || dynamicRefs.length === 0) return;

    const decidedCount = data.likedReferenceIds.length + data.passedReferenceIds.length;
    if (decidedCount < dynamicRefs.length - 2) return;

    loadingMoreRef.current = true;
    setRefsLoadingMore(true);

    const params = new URLSearchParams({
      industry: data.industry || "",
      details: data.industryDetails.trim(),
      offset: String(dynamicRefs.length),
      limit: "10",
    });

    fetch(`/api/onboarding/references?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { items?: WebsiteReferenceItem[]; hasMore?: boolean } | null) => {
        if (json && Array.isArray(json.items) && json.items.length > 0) {
          setDynamicRefs((prev) => {
            const existing = new Set(prev.map((item) => item.id));
            const fresh = json.items!.filter((item) => !existing.has(item.id));
            return [...prev, ...fresh];
          });
          setRefsHasMore(Boolean(json.hasMore));
        } else {
          setRefsHasMore(false);
        }
      })
      .catch(() => {
        setRefsHasMore(false);
      })
      .finally(() => {
        loadingMoreRef.current = false;
        setRefsLoadingMore(false);
      });
  }, [
    currentStep,
    data.industry,
    data.industryDetails,
    data.likedReferenceIds.length,
    data.passedReferenceIds.length,
    dynamicRefs.length,
    refsHasMore,
    refsLoading,
  ]);

  const activeReferenceCards = dynamicRefs.length > 0 ? dynamicRefs : matchedReferences;

  const hasUploadedMaterials =
    data.uploadedFiles.length > 0 || data.materialsLink.trim().length > 0;

  const canProceed = useMemo(() => {
    switch (currentStep) {
      case "q1-company":
        return data.companyName.trim().length > 0;
      case "q2-industry":
        return data.industry !== "" || data.industryDetails.trim().length > 0;
      case "q3-presence":
        return data.hasOnlinePresence !== null;
      case "q4-materials":
        return true; // Can upload OR click "I don't have these yet"
      case "q5-summary":
        return hasUploadedMaterials || data.businessSummary.trim().length > 0;
      case "q6-type-goal":
        return data.websiteType !== "" && data.primaryGoal !== "";
      case "q7-domain":
        if (data.ownsDomain === null) return false;
        if (data.ownsDomain) return data.existingDomain.trim().length > 0;
        return data.suggestDomain || data.domainChoices.some((c) => c.trim().length > 0);
      case "q8-tinder":
        return true;
      case "q9-vibe":
        return true;
      case "q10-links":
        return true;
      default:
        return true;
    }
  }, [currentStep, data, hasUploadedMaterials]);

  const goToStep = useCallback((nextIdx: number) => {
    setStepIndex(Math.max(0, Math.min(STEPS.length - 1, nextIdx)));
    setTransitionKey((k) => k + 1);
  }, []);

  const handleNext = useCallback(() => {
    if (stepIndex < STEPS.length - 1) {
      goToStep(stepIndex + 1);
    }
  }, [goToStep, stepIndex]);

  const handleBack = useCallback(() => {
    if (stepIndex > 0) {
      goToStep(stepIndex - 1);
    }
  }, [goToStep, stepIndex]);

  const handleSubmit = async () => {
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const cleanedLinks = data.referenceLinks.filter((l) => l.url.trim().length > 0);
      const payload = {
        ...data,
        referenceLinks: cleanedLinks,
        // Strip base64 dataUrl if huge; keep metadata
        uploadedFiles: data.uploadedFiles.map((f) => ({
          id: f.id,
          name: f.name,
          size: f.size,
          type: f.type,
        })),
      };

      const res = await fetch("/api/onboarding/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = (await res.json()) as { id?: string; error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Failed to submit onboarding.");
      }

      setSubmissionId(json.id || `WAAS-${Date.now().toString(36).toUpperCase()}`);
      setIsComplete(true);
      localStorage.removeItem(STORAGE_KEY);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Keyboard Enter to advance on text inputs / breakers
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isComplete) return;
      const target = e.target as HTMLElement | null;
      const isTextarea = target?.tagName === "TEXTAREA";
      if (e.key === "Enter" && !isTextarea && !e.shiftKey) {
        if (currentStep === "q10-links") return; // Use explicit submit button on last step
        if (canProceed && currentStep !== "q8-tinder") {
          e.preventDefault();
          handleNext();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canProceed, currentStep, handleNext, isComplete]);

  const handleFileUpload = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const next: UploadedMaterial[] = Array.from(files).map((file) => ({
      id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: file.name,
      size: file.size,
      type: file.type,
    }));
    setData((prev) => ({
      ...prev,
      hasMaterials: true,
      uploadedFiles: [...prev.uploadedFiles, ...next],
    }));
  };

  const toggleIntegration = (name: string) => {
    setData((prev) => ({
      ...prev,
      integrations: prev.integrations.includes(name)
        ? prev.integrations.filter((i) => i !== name)
        : [...prev.integrations, name],
    }));
  };

  const addReferenceLink = () => {
    if (data.referenceLinks.length >= 5) return;
    setData((prev) => ({
      ...prev,
      referenceLinks: [
        ...prev.referenceLinks,
        { id: `link-${Date.now()}`, url: "", note: "" },
      ],
    }));
  };

  const updateReferenceLink = (id: string, field: "url" | "note", value: string) => {
    setData((prev) => ({
      ...prev,
      referenceLinks: prev.referenceLinks.map((item) =>
        item.id === id ? { ...item, [field]: value } : item,
      ),
    }));
  };

  const removeReferenceLink = (id: string) => {
    setData((prev) => ({
      ...prev,
      referenceLinks: prev.referenceLinks.filter((item) => item.id !== id),
    }));
  };

  if (isComplete) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#111310] px-4 py-12 text-[#e8eae0]">
        <ConfettiBurst variant="celebration" />

        <div className="pointer-events-none fixed inset-0 overflow-hidden">
          <div className="absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full bg-[#a3b840]/12 blur-[130px]" />
        </div>

        <div className="motion-pop relative z-10 w-full max-w-xl rounded-3xl border border-white/10 bg-[#171914] p-8 text-center shadow-2xl shadow-black/50 sm:p-12">
          <div className="relative mx-auto flex h-24 w-24 items-center justify-center">
            <span className="absolute inset-0 animate-ping rounded-full bg-[#a3b840]/20 [animation-duration:2.2s]" />
            <span className="absolute inset-2 animate-pulse rounded-full border border-[#a3b840]/35 bg-[#a3b840]/10" />
            <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-[#a3b840] text-[#111310] shadow-lg shadow-[#a3b840]/25">
              <CheckCircle2 size={34} />
            </div>
          </div>

          <p className="mt-6 text-xs font-bold uppercase tracking-[0.2em] text-[#a3b840]">
            Onboarding Complete
          </p>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#f3f4ec] sm:text-4xl">
            We&apos;ve got everything for {data.companyName}!
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-white/60 sm:text-base">
            No long proposals needed — our team is already reviewing your brief and style preferences to craft your website.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-[#111310] text-[#e8eae0]">
      {/* Subtle ambient glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-[#a3b840]/8 blur-[120px]" />
        <div className="absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-[#a3b840]/6 blur-[120px]" />
      </div>

      {/* Top Bar + Progress */}
      <header className="relative z-10 mx-auto flex w-full max-w-3xl items-center justify-between px-5 pt-6 pb-4">
        <div className="relative h-8 w-32">
          <Image
            alt="Supercraft"
            className="object-contain object-left"
            fill
            priority
            sizes="128px"
            src="/supercraft-logoonly.png"
          />
        </div>

        <div className="flex items-center gap-3 text-xs font-medium text-white/50">
          {!isBreaker && (
            <span>
              Question <span className="font-semibold text-[#c8db5a]">{currentQuestionNumber}</span> of{" "}
              {QUESTION_STEPS.length}
            </span>
          )}
          <span className="rounded-full border border-white/10 bg-[#171914] px-2.5 py-1 font-mono text-[11px] text-[#a3b840]">
            {progressPercent}%
          </span>
        </div>
      </header>

      {/* Progress Bar */}
      <div className="relative z-10 mx-auto w-full max-w-3xl px-5">
        <div className="h-1 w-full overflow-hidden rounded-full bg-white/8">
          <div
            className="h-full rounded-full bg-[#a3b840] transition-all duration-500 ease-out"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Main Centered Question Stage */}
      <main className="relative z-10 mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-5 py-10">
        <div key={transitionKey} className="motion-fade-in">
          {/* Q1: Company Name */}
          {currentStep === "q1-company" && (
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-[#a3b840]">
                <Building2 size={14} /> 01 · Welcome
              </span>
              <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#f3f4ec] sm:text-4xl">
                What&apos;s your company name?
              </h1>
              <p className="mt-2 text-sm text-white/55 sm:text-base">
                Let&apos;s kick things off. No long proposals — just a few quick questions to get your site rolling.
              </p>

              <input
                autoFocus
                className="mt-8 w-full border-b-2 border-white/15 bg-transparent pb-3 text-2xl font-semibold text-white placeholder:text-white/25 focus:border-[#a3b840] focus:outline-none transition sm:text-3xl"
                onChange={(e) => setData((prev) => ({ ...prev, companyName: e.target.value }))}
                placeholder="e.g. Acme Studio"
                type="text"
                value={data.companyName}
              />
            </div>
          )}

          {/* Q2: Industry */}
          {currentStep === "q2-industry" && (
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-[#a3b840]">
                02 · Industry
              </span>
              <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#f3f4ec] sm:text-4xl">
                Which industry is {data.companyName || "your business"} in?
              </h1>
              <p className="mt-2 text-sm text-white/55">
                This helps us tailor the design references we show you later.
              </p>

              <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {INDUSTRIES.map((ind) => {
                  const selected = data.industry === ind.id;
                  return (
                    <button
                      key={ind.id}
                      className={`motion-lift flex flex-col items-start rounded-2xl border p-4 text-left transition ${
                        selected
                          ? "border-[#a3b840] bg-[#a3b840]/15 shadow-lg shadow-[#a3b840]/10"
                          : "border-white/10 bg-[#171914] hover:border-white/25"
                      }`}
                      onClick={() => {
                        setData((prev) => ({ ...prev, industry: ind.id }));
                      }}
                      type="button"
                    >
                      <span className="text-xl">{ind.emoji}</span>
                      <span className="mt-2 text-sm font-semibold text-[#f3f4ec]">{ind.label}</span>
                      <span className="mt-0.5 text-[11px] text-white/45">{ind.hint}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-white/55">
                  Describe your industry or niche{" "}
                  <span className="font-normal normal-case text-white/35">
                    ({data.industry && data.industry !== "other" ? "optional — add specifics" : "tell us what you do"})
                  </span>
                </label>
                <textarea
                  className="mt-2 w-full rounded-xl border border-white/10 bg-[#171914] px-4 py-3 text-sm text-[#f3f4ec] placeholder:text-white/25 focus:border-[#a3b840] focus:outline-none transition"
                  onChange={(e) => setData((prev) => ({ ...prev, industryDetails: e.target.value }))}
                  placeholder="e.g. Aesthetic & dermatology clinic specializing in laser treatments, or B2B cold-chain logistics..."
                  rows={2}
                  value={data.industryDetails}
                />
              </div>
            </div>
          )}

          {/* Q3: Existing Online Presence */}
          {currentStep === "q3-presence" && (
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-[#a3b840]">
                <Globe size={14} /> 03 · Online Presence
              </span>
              <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#f3f4ec] sm:text-4xl">
                Do you already have a website or social pages?
              </h1>
              <p className="mt-2 text-sm text-white/55">
                If you do, we&apos;ll pull your existing vibe, colors, and context automatically.
              </p>

              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  className={`motion-lift rounded-2xl border p-4 text-left transition ${
                    data.hasOnlinePresence === true
                      ? "border-[#a3b840] bg-[#a3b840]/15"
                      : "border-white/10 bg-[#171914] hover:border-white/25"
                  }`}
                  onClick={() => setData((prev) => ({ ...prev, hasOnlinePresence: true }))}
                  type="button"
                >
                  <p className="text-sm font-semibold text-[#f3f4ec]">Yes, we&apos;re online</p>
                  <p className="mt-1 text-xs text-white/50">Share your current site or socials</p>
                </button>

                <button
                  className={`motion-lift rounded-2xl border p-4 text-left transition ${
                    data.hasOnlinePresence === false
                      ? "border-[#a3b840] bg-[#a3b840]/15"
                      : "border-white/10 bg-[#171914] hover:border-white/25"
                  }`}
                  onClick={() => {
                    setData((prev) => ({
                      ...prev,
                      hasOnlinePresence: false,
                      websiteUrl: "",
                      socialLinks: "",
                    }));
                    setTimeout(handleNext, 180);
                  }}
                  type="button"
                >
                  <p className="text-sm font-semibold text-[#f3f4ec]">Starting from scratch</p>
                  <p className="mt-1 text-xs text-white/50">Brand new presence</p>
                </button>
              </div>

              {data.hasOnlinePresence === true && (
                <div className="motion-fade-in mt-5 space-y-3">
                  <input
                    className="w-full rounded-xl border border-white/12 bg-[#171914] px-4 py-3 text-sm text-white placeholder:text-white/35 focus:border-[#a3b840] focus:outline-none"
                    onChange={(e) => setData((prev) => ({ ...prev, websiteUrl: e.target.value }))}
                    placeholder="Current website URL (optional, e.g. https://acme.com)"
                    type="url"
                    value={data.websiteUrl}
                  />
                  <input
                    className="w-full rounded-xl border border-white/12 bg-[#171914] px-4 py-3 text-sm text-white placeholder:text-white/35 focus:border-[#a3b840] focus:outline-none"
                    onChange={(e) => setData((prev) => ({ ...prev, socialLinks: e.target.value }))}
                    placeholder="Instagram / LinkedIn / TikTok handle or URL (optional)"
                    type="text"
                    value={data.socialLinks}
                  />
                </div>
              )}
            </div>
          )}

          {/* Page Breaker 1 */}
          {currentStep === "break-1" && (
            <PageBreaker
              badge="Great Start"
              onContinue={handleNext}
              progressPercent={progressPercent}
              subtitle="Next up: if you already have a company profile or brochure, drop it in so you barely have to type."
              title={`Nice to meet you, ${data.companyName || "team"}!`}
            />
          )}

          {/* Q4: Company Materials Upload */}
          {currentStep === "q4-materials" && (
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-[#a3b840]">
                <FileText size={14} /> 04 · Existing Materials
              </span>
              <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#f3f4ec] sm:text-4xl">
                Got a company profile, deck, or service catalogue?
              </h1>
              <p className="mt-2 text-sm text-white/55">
                Upload it or paste a link so we can extract your services and credentials without making you re-type them.
              </p>

              {/* Dropzone */}
              <label className="mt-6 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-white/15 bg-[#171914] px-6 py-8 text-center transition hover:border-[#a3b840]/50 hover:bg-[#1b1e17]">
                <Upload className="text-[#a3b840]" size={26} />
                <p className="mt-3 text-sm font-semibold text-[#f3f4ec]">
                  Click to upload files
                </p>
                <p className="mt-1 text-xs text-white/45">
                  PDF, PPTX, DOCX, or images (Company Profile, Credentials, Catalogue)
                </p>
                <input
                  className="hidden"
                  multiple
                  onChange={(e) => handleFileUpload(e.target.files)}
                  type="file"
                />
              </label>

              {data.uploadedFiles.length > 0 && (
                <div className="mt-3 space-y-2">
                  {data.uploadedFiles.map((file) => (
                    <div
                      key={file.id}
                      className="flex items-center justify-between rounded-xl border border-[#a3b840]/30 bg-[#a3b840]/10 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <FileText className="shrink-0 text-[#a3b840]" size={15} />
                        <span className="truncate font-medium text-white">{file.name}</span>
                        <span className="text-white/45">({formatBytes(file.size)})</span>
                      </div>
                      <button
                        className="text-white/45 hover:text-rose-400"
                        onClick={() =>
                          setData((prev) => ({
                            ...prev,
                            uploadedFiles: prev.uploadedFiles.filter((f) => f.id !== file.id),
                          }))
                        }
                        type="button"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-4">
                <input
                  className="w-full rounded-xl border border-white/12 bg-[#171914] px-4 py-3 text-sm text-white placeholder:text-white/35 focus:border-[#a3b840] focus:outline-none"
                  onChange={(e) =>
                    setData((prev) => ({
                      ...prev,
                      hasMaterials: e.target.value.trim().length > 0 ? true : prev.hasMaterials,
                      materialsLink: e.target.value,
                    }))
                  }
                  placeholder="Or paste a Google Drive / Notion / Dropbox link"
                  type="url"
                  value={data.materialsLink}
                />
              </div>

              {/* Explicit "I don't have these" option */}
              <button
                className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-white/50 underline decoration-white/20 underline-offset-4 transition hover:text-[#c8db5a]"
                onClick={() => {
                  setData((prev) => ({
                    ...prev,
                    hasMaterials: false,
                    uploadedFiles: [],
                    materialsLink: "",
                  }));
                  handleNext();
                }}
                type="button"
              >
                I don&apos;t have any of these yet — skip this step →
              </button>
            </div>
          )}

          {/* Q5: Business Summary */}
          {currentStep === "q5-summary" && (
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-[#a3b840]">
                  05 · About Your Business
                </span>
                {hasUploadedMaterials && (
                  <span className="rounded-full border border-[#a3b840]/30 bg-[#a3b840]/12 px-2.5 py-0.5 text-[11px] font-medium text-[#c8db5a]">
                    Optional — we&apos;ll pull from your uploaded materials
                  </span>
                )}
              </div>

              <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#f3f4ec] sm:text-4xl">
                {hasUploadedMaterials
                  ? "Anything else we should know?"
                  : "Tell us what you do in 2–3 sentences."}
              </h1>
              <p className="mt-2 text-sm text-white/55">
                {hasUploadedMaterials
                  ? "Feel free to skip, or add a quick note on your ideal customer and what makes you stand out."
                  : "Who is your ideal customer, what do you offer, and what makes you different?"}
              </p>

              <textarea
                autoFocus
                className="mt-6 min-h-[140px] w-full rounded-2xl border border-white/12 bg-[#171914] p-4 text-sm leading-relaxed text-white placeholder:text-white/30 focus:border-[#a3b840] focus:outline-none"
                onChange={(e) => setData((prev) => ({ ...prev, businessSummary: e.target.value }))}
                placeholder="e.g. We help boutique hotels in Southeast Asia automate guest check-ins and upsells..."
                value={data.businessSummary}
              />
            </div>
          )}

          {/* Q6: Website Type (E-commerce vs Non-E-commerce) & Primary Goal */}
          {currentStep === "q6-type-goal" && (
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-[#a3b840]">
                <ShoppingBag size={14} /> 06 · Website Type & Goal
              </span>
              <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#f3f4ec] sm:text-4xl">
                What kind of website are we building?
              </h1>

              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  className={`motion-lift rounded-2xl border p-4 text-left transition ${
                    data.websiteType === "non-ecommerce"
                      ? "border-[#a3b840] bg-[#a3b840]/15"
                      : "border-white/10 bg-[#171914] hover:border-white/25"
                  }`}
                  onClick={() =>
                    setData((prev) => ({
                      ...prev,
                      websiteType: "non-ecommerce",
                      primaryGoal: NON_ECOMMERCE_GOALS.some((g) => g.id === prev.primaryGoal)
                        ? prev.primaryGoal
                        : "",
                    }))
                  }
                  type="button"
                >
                  <p className="text-base font-semibold text-[#f3f4ec]">Company / Service Site</p>
                  <p className="mt-1 text-xs text-white/50">
                    Showcase services, portfolio, and capture leads (No online checkout)
                  </p>
                </button>

                <button
                  className={`motion-lift rounded-2xl border p-4 text-left transition ${
                    data.websiteType === "ecommerce"
                      ? "border-[#a3b840] bg-[#a3b840]/15"
                      : "border-white/10 bg-[#171914] hover:border-white/25"
                  }`}
                  onClick={() =>
                    setData((prev) => ({
                      ...prev,
                      websiteType: "ecommerce",
                      primaryGoal: ECOMMERCE_GOALS.some((g) => g.id === prev.primaryGoal)
                        ? prev.primaryGoal
                        : "",
                    }))
                  }
                  type="button"
                >
                  <p className="text-base font-semibold text-[#f3f4ec]">E-commerce Store</p>
                  <p className="mt-1 text-xs text-white/50">
                    Sell products with cart, checkout &amp; online payments
                  </p>
                </button>
              </div>

              <p className="mt-6 text-xs font-bold uppercase tracking-[0.15em] text-white/55">
                #1 Action you want visitors to take
              </p>
              {!data.websiteType ? (
                <p className="mt-3 text-xs text-white/40">
                  Select a website type above to see tailored visitor actions.
                </p>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  {(data.websiteType === "ecommerce" ? ECOMMERCE_GOALS : NON_ECOMMERCE_GOALS).map(
                    (goal) => {
                      const selected = data.primaryGoal === goal.id;
                      return (
                        <button
                          key={goal.id}
                          className={`rounded-full border px-4 py-2 text-xs font-semibold transition ${
                            selected
                              ? "border-[#a3b840] bg-[#a3b840] text-[#111310]"
                              : "border-white/12 bg-[#171914] text-white/70 hover:border-white/30"
                          }`}
                          onClick={() => setData((prev) => ({ ...prev, primaryGoal: goal.id }))}
                          type="button"
                        >
                          {goal.label}
                        </button>
                      );
                    },
                  )}
                </div>
              )}
            </div>
          )}

          {/* Page Breaker 2 */}
          {currentStep === "break-2" && (
            <PageBreaker
              badge="Halfway There"
              onContinue={handleNext}
              progressPercent={progressPercent}
              subtitle="Scope is locked in! Next, let's sort out your domain name — and then jump into the fun visual part."
              title="You're flying through this!"
            />
          )}

          {/* Q7: Domain & Integrations */}
          {currentStep === "q7-domain" && (
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-[#a3b840]">
                <Globe size={14} /> 07 · Domain &amp; Tools
              </span>
              <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#f3f4ec] sm:text-4xl">
                Do you already own a domain name?
              </h1>

              <div className="mt-6 grid grid-cols-2 gap-3">
                <button
                  className={`motion-lift rounded-2xl border p-4 text-left transition ${
                    data.ownsDomain === true
                      ? "border-[#a3b840] bg-[#a3b840]/15"
                      : "border-white/10 bg-[#171914] hover:border-white/25"
                  }`}
                  onClick={() =>
                    setData((prev) => ({ ...prev, ownsDomain: true, suggestDomain: false }))
                  }
                  type="button"
                >
                  <p className="text-sm font-semibold text-[#f3f4ec]">Yes, I own one</p>
                </button>

                <button
                  className={`motion-lift rounded-2xl border p-4 text-left transition ${
                    data.ownsDomain === false
                      ? "border-[#a3b840] bg-[#a3b840]/15"
                      : "border-white/10 bg-[#171914] hover:border-white/25"
                  }`}
                  onClick={() => setData((prev) => ({ ...prev, ownsDomain: false }))}
                  type="button"
                >
                  <p className="text-sm font-semibold text-[#f3f4ec]">No, I need one</p>
                </button>
              </div>

              {data.ownsDomain === true && (
                <div className="motion-fade-in mt-4">
                  <input
                    className="w-full rounded-xl border border-white/12 bg-[#171914] px-4 py-3 text-sm text-white placeholder:text-white/35 focus:border-[#a3b840] focus:outline-none"
                    onChange={(e) =>
                      setData((prev) => ({ ...prev, existingDomain: e.target.value }))
                    }
                    placeholder="e.g. mycompany.com"
                    type="text"
                    value={data.existingDomain}
                  />
                </div>
              )}

              {data.ownsDomain === false && (
                <div className="motion-fade-in mt-4 space-y-3 rounded-2xl border border-white/10 bg-[#171914] p-4">
                  <p className="text-xs font-medium text-white/65">
                    Give up to 3 domain choices you&apos;d like (in case your first pick is taken):
                  </p>
                  {[0, 1, 2].map((idx) => (
                    <input
                      key={idx}
                      className="w-full rounded-xl border border-white/10 bg-[#111310] px-3.5 py-2.5 text-sm text-white placeholder:text-white/30 focus:border-[#a3b840] focus:outline-none disabled:opacity-40"
                      disabled={data.suggestDomain}
                      onChange={(e) => {
                        const nextChoices: [string, string, string] = [...data.domainChoices] as [
                          string,
                          string,
                          string,
                        ];
                        nextChoices[idx] = e.target.value;
                        setData((prev) => ({ ...prev, domainChoices: nextChoices }));
                      }}
                      placeholder={`Choice ${idx + 1} (e.g. ${data.companyName ? data.companyName.toLowerCase().replace(/\s+/g, "") : "brand"}.com)`}
                      type="text"
                      value={data.domainChoices[idx]}
                    />
                  ))}

                  <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-xs font-medium text-[#c8db5a]">
                    <input
                      checked={data.suggestDomain}
                      className="h-4 w-4 rounded accent-[#a3b840]"
                      onChange={(e) =>
                        setData((prev) => ({ ...prev, suggestDomain: e.target.checked }))
                      }
                      type="checkbox"
                    />
                    Skip &amp; I&apos;d like you to suggest available domains for me
                  </label>
                </div>
              )}

              <p className="mt-6 text-xs font-bold uppercase tracking-[0.15em] text-white/55">
                Optional integrations
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {INTEGRATIONS.map((item) => {
                  const active = data.integrations.includes(item);
                  return (
                    <button
                      key={item}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                        active
                          ? "border-[#a3b840] bg-[#a3b840]/20 text-[#d4e37b]"
                          : "border-white/10 bg-[#171914] text-white/60 hover:border-white/25"
                      }`}
                      onClick={() => toggleIntegration(item)}
                      type="button"
                    >
                      {active && <Check size={12} />}
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Q8: Tinder-style Website Reference Deck */}
          {currentStep === "q8-tinder" && (
            <div>
              <div className="mb-5 text-center">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-[#a3b840]">
                  <Sparkles size={14} /> 08 · Visual Style Match
                </span>
                <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#f3f4ec] sm:text-3xl">
                  Swipe right on styles you love
                </h1>
                <p className="mt-1 text-xs text-white/55 sm:text-sm">
                  Curated for your industry. Trust your gut — swipe right to like, left to pass.
                </p>
              </div>

              <TinderSwipeDeck
                cards={activeReferenceCards}
                hasMore={refsHasMore}
                likedIds={data.likedReferenceIds}
                loading={refsLoading && dynamicRefs.length === 0}
                loadingMore={refsLoadingMore}
                onChange={(likedIds, passedIds) =>
                  setData((prev) => {
                    const prevById = new Map(
                      (prev.likedReferences ?? []).map((item) => [item.id, item]),
                    );
                    const deckById = new Map(
                      activeReferenceCards.map((item) => [item.id, item]),
                    );
                    const likedReferences: LikedReferenceSnapshot[] = likedIds
                      .map((id) => {
                        const card = deckById.get(id);
                        if (card) {
                          return {
                            id: card.id,
                            title: card.title,
                            imageUrl: card.imageUrl,
                            source: card.source,
                            sourceUrl: card.sourceUrl,
                          };
                        }
                        return prevById.get(id) ?? null;
                      })
                      .filter((x): x is LikedReferenceSnapshot => Boolean(x));

                    return {
                      ...prev,
                      likedReferenceIds: likedIds,
                      likedReferences,
                      passedReferenceIds: passedIds,
                    };
                  })
                }
                passedIds={data.passedReferenceIds}
              />
            </div>
          )}

          {/* Page Breaker 3 */}
          {currentStep === "break-3" && (
            <PageBreaker
              badge="Almost Done"
              onContinue={handleNext}
              progressPercent={progressPercent}
              subtitle="Just two quick creative touches left so our designers nail your brand personality on the first try."
              title="Awesome taste! Final stretch."
            />
          )}

          {/* Q9: Brand Vibe Sliders */}
          {currentStep === "q9-vibe" && (
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-[#a3b840]">
                09 · Brand Personality
              </span>
              <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#f3f4ec] sm:text-4xl">
                Dial in your brand&apos;s vibe
              </h1>
              <p className="mt-2 mb-6 text-sm text-white/55">
                Drag the sliders to show where {data.companyName || "your brand"} sits.
              </p>

              <VibeSliders
                onChange={(vibeSliders) => setData((prev) => ({ ...prev, vibeSliders }))}
                value={data.vibeSliders}
              />
            </div>
          )}

          {/* Q10: Final Question — Reference Links You Love */}
          {currentStep === "q10-links" && (
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-[#a3b840]">
                <Link2 size={14} /> 10 · Final Step
              </span>
              <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#f3f4ec] sm:text-4xl">
                Any reference websites you love?
              </h1>
              <p className="mt-2 text-sm text-white/55">
                Drop 1–5 links you admire (competitors or any industry). Notes are completely optional.
              </p>

              <div className="mt-6 space-y-3">
                {data.referenceLinks.map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-white/10 bg-[#171914] p-3.5 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-white/35">0{idx + 1}</span>
                      <input
                        className="flex-1 bg-transparent text-sm text-white placeholder:text-white/30 focus:outline-none"
                        onChange={(e) => updateReferenceLink(item.id, "url", e.target.value)}
                        placeholder="https://example.com"
                        type="url"
                        value={item.url}
                      />
                      {data.referenceLinks.length > 1 && (
                        <button
                          className="text-white/35 hover:text-rose-400"
                          onClick={() => removeReferenceLink(item.id)}
                          type="button"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                    <input
                      className="w-full border-t border-white/6 bg-transparent pt-2 text-xs text-white/80 placeholder:text-white/25 focus:outline-none"
                      onChange={(e) => updateReferenceLink(item.id, "note", e.target.value)}
                      placeholder="What do you like about it? (Optional)"
                      type="text"
                      value={item.note ?? ""}
                    />
                  </div>
                ))}

                {data.referenceLinks.length < 5 && (
                  <button
                    className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-white/15 px-4 py-2 text-xs font-semibold text-white/60 transition hover:border-[#a3b840]/50 hover:text-[#c8db5a]"
                    onClick={addReferenceLink}
                    type="button"
                  >
                    <Plus size={14} />
                    Add another link
                  </button>
                )}
              </div>

              {submitError && (
                <p className="mt-3 text-xs font-medium text-rose-400">{submitError}</p>
              )}

              {isSubmitting && (
                <div className="mt-6 rounded-2xl border border-[#a3b840]/25 bg-[#171914] p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium text-[#d4e37b]">
                      <Loader2 className="animate-spin text-[#a3b840]" size={14} />
                      {SUBMIT_STATUS_STEPS[submitStatusIdx]}
                    </span>
                    <span className="font-mono text-[11px] text-white/55">
                      {Math.round(submitProgress)}%
                    </span>
                  </div>
                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-[#a3b840] transition-all duration-300 ease-out"
                      style={{ width: `${submitProgress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom Navigation Controls */}
        {!isBreaker && (
          <div className="mt-10 flex items-center justify-between border-t border-white/8 pt-6">
            <button
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white/55 transition hover:bg-white/5 hover:text-white disabled:pointer-events-none disabled:opacity-25"
              disabled={stepIndex === 0}
              onClick={handleBack}
              type="button"
            >
              <ArrowLeft size={15} />
              Back
            </button>

            {currentStep === "q10-links" ? (
              <button
                className="motion-lift inline-flex items-center gap-2 rounded-xl bg-[#a3b840] px-6 py-3 text-sm font-bold text-[#111310] shadow-lg shadow-[#a3b840]/20 transition hover:bg-[#b5cb4b] disabled:opacity-50"
                disabled={isSubmitting}
                onClick={handleSubmit}
                type="button"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="animate-spin" size={16} />
                    Submitting...
                  </>
                ) : (
                  <>
                    Complete Onboarding
                    <Check size={16} />
                  </>
                )}
              </button>
            ) : (
              <div className="flex items-center gap-3">
                {currentStep !== "q8-tinder" && (
                  <span className="hidden text-[11px] text-white/35 sm:inline">
                    Press <kbd className="rounded bg-white/8 px-1.5 py-0.5 font-mono">Enter ↵</kbd>
                  </span>
                )}
                <button
                  className="motion-lift inline-flex items-center gap-2 rounded-xl bg-[#a3b840] px-6 py-3 text-sm font-bold text-[#111310] shadow-lg shadow-[#a3b840]/15 transition hover:bg-[#b5cb4b] disabled:pointer-events-none disabled:opacity-35"
                  disabled={!canProceed}
                  onClick={handleNext}
                  type="button"
                >
                  Continue
                  <ArrowRight size={16} />
                </button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
