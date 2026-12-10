"use client";

import { toCanvas } from "html-to-image";
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  MapPin,
  Maximize2,
  MessageSquare,
  Monitor,
  MousePointer2,
  Paperclip,
  Pause,
  Play,
  RotateCcw,
  Send,
  Share2,
  SkipBack,
  SkipForward,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  DEFAULT_WALKTHROUGH_VOICE,
  WALKTHROUGH_VOICES,
  type ExtractedDesignProfile,
  type ExtractedPageElement,
  type ProjectWalkthrough,
  type WalkthroughStep,
} from "@/utils/walkthrough-prompt";

export type ViewportMode = "desktop" | "tablet" | "mobile";

const VIEWPORT_DIMENSIONS: Record<ViewportMode, { width: number; height: number }> = {
  desktop: { width: 1400, height: 860 },
  tablet: { width: 768, height: 1024 },
  mobile: { width: 390, height: 844 },
};

interface PinComment {
  id: string;
  feedbackId: string;
  body: string;
  authorType: string;
  authorName?: string | null;
  createdAt: string;
}

interface PinItem {
  id: string;
  selector: string | null;
  coordinates: { x?: number; y?: number; offsetX?: number; offsetY?: number; scrollY?: number } | null;
  commentText: string;
  author: string;
  status: string;
  priority: string;
  urlPath: string | null;
  createdAt: string;
  imageUrls: string[];
  metadata?: Record<string, unknown>;
  comments?: PinComment[];
}

interface PendingPinClick {
  x: number;
  y: number;
  offsetX?: number;
  offsetY?: number;
  clientX: number;
  clientY: number;
  scrollY: number;
  urlPath: string;
  wpPostId: number | null;
  elementStack: Array<{
    elementorId: string | null;
    widgetType: string | null;
    tagName: string;
    textSnippet: string;
  }>;
  selector: string;
}

interface VisualCommenterProps {
  mode: "team" | "client";
  projectId: string;
  projectName: string;
  embedPublicKey: string;
  feedbackPasscode: string;
  stagingUrl: string | null;
  liveUrl: string | null;
  initialTarget?: "staging" | "live";
  initialPath?: string;
  backHref?: string;
}

function normalizeCustomPath(raw: string): string {
  const trimmed = raw.trim();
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
    if (!rawPathname.startsWith("/")) {
      rawPathname = `/${rawPathname}`;
    }
  }
  const cleanPathname = rawPathname.replace(/^\/+/, "/").replace(/\/+$/, "") || "/";
  return `${cleanPathname}${search}`;
}

const TRANSPARENT_PIXEL_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

async function fetchProxiedAssetAsDataUrl(embedKey: string, assetUrl: string): Promise<string | null> {
  try {
    const endpoint = `/api/review-proxy/asset?key=${encodeURIComponent(embedKey)}&url=${encodeURIComponent(assetUrl)}`;
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function hasUsableUrl(url: string | null | undefined) {
  const trimmed = (url || "").trim();
  return Boolean(trimmed && !trimmed.includes("staging.example.com"));
}

function formatRelativeTime(iso: string) {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export default function VisualCommenter({
  mode,
  projectId,
  projectName,
  embedPublicKey,
  feedbackPasscode,
  stagingUrl,
  liveUrl,
  initialTarget,
  initialPath,
  backHref,
}: VisualCommenterProps) {
  const hasStaging = hasUsableUrl(stagingUrl);
  const hasLive = hasUsableUrl(liveUrl);

  const resolvedDefaultTarget: "staging" | "live" =
    initialTarget === "staging" && hasStaging
      ? "staging"
      : initialTarget === "live" && hasLive
        ? "live"
        : hasLive
          ? "live"
          : "staging";

  const [siteTarget, setSiteTarget] = useState<"staging" | "live">(resolvedDefaultTarget);
  const [urlPath, setUrlPath] = useState(() => normalizeCustomPath(initialPath || "/"));
  const [pathInput, setPathInput] = useState(() => normalizeCustomPath(initialPath || "/"));
  const [clientReviewOpen, setClientReviewOpen] = useState(mode === "team");
  const [interactionMode, setInteractionMode] = useState<"comment" | "browse">(
    mode === "team" ? "comment" : "browse",
  );
  const [viewport, setViewport] = useState<ViewportMode>("desktop");
  const [showPins, setShowPins] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"open" | "resolved" | "all">("open");
  const [scopeFilter, setScopeFilter] = useState<"page" | "all">("page");

  // Client passcode + name gate
  const [gateUnlocked, setGateUnlocked] = useState(mode === "team");
  const isFullBrowse = mode === "client" && (!gateUnlocked || !clientReviewOpen);
  const [reviewerName, setReviewerName] = useState(mode === "team" ? "Supercraft Team" : "");
  const [passcodeInput, setPasscodeInput] = useState("");
  const [gateError, setGateError] = useState<string | null>(null);
  const [verifyingGate, setVerifyingGate] = useState(false);

  // Pins & comments
  const [pins, setPins] = useState<PinItem[]>([]);
  const [loadingPins, setLoadingPins] = useState(true);
  const [activePinId, setActivePinId] = useState<string | null>(null);
  const [pendingClick, setPendingClick] = useState<PendingPinClick | null>(null);
  const [newCommentText, setNewCommentText] = useState("");
  const [pendingAttachmentUrl, setPendingAttachmentUrl] = useState<string | null>(null);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [submittingPin, setSubmittingPin] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [sendingReplyId, setSendingReplyId] = useState<string | null>(null);

  // Modals / Lightbox / Share
  const [shareOpen, setShareOpen] = useState(false);
  const [sharePathMode, setSharePathMode] = useState<"home" | "current">("home");
  const [shareCopiedKey, setShareCopiedKey] = useState<"live" | "staging" | "default" | null>(null);
  const [activePasscode, setActivePasscode] = useState(feedbackPasscode || "1234");
  const [passcodeDraft, setPasscodeDraft] = useState(feedbackPasscode || "1234");
  const [savingPasscode, setSavingPasscode] = useState(false);
  const [passcodeSaved, setPasscodeSaved] = useState(false);
  const [passcodeCopied, setPasscodeCopied] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  // Guided Walkthrough (pre-generated UX + TTS narration)
  const [rightPanelTab, setRightPanelTab] = useState<"comments" | "walkthrough">("comments");
  const [walkthrough, setWalkthrough] = useState<ProjectWalkthrough | null>(null);
  const [walkthroughLoading, setWalkthroughLoading] = useState(false);
  const [walkthroughVoice, setWalkthroughVoice] = useState(DEFAULT_WALKTHROUGH_VOICE);
  const [walkthroughGuidance, setWalkthroughGuidance] = useState("");
  const [walkthroughIncludeHeader, setWalkthroughIncludeHeader] = useState(true);
  const [walkthroughIncludeVisualDirection, setWalkthroughIncludeVisualDirection] = useState(true);
  const [walkthroughIncludeFooter, setWalkthroughIncludeFooter] = useState(true);
  const [walkthroughStepsDraft, setWalkthroughStepsDraft] = useState<WalkthroughStep[]>([]);
  const [walkthroughGenerating, setWalkthroughGenerating] = useState(false);
  const [walkthroughProgress, setWalkthroughProgress] = useState<{
    percent: number;
    message: string;
  } | null>(null);
  const [walkthroughSaving, setWalkthroughSaving] = useState(false);
  const [walkthroughError, setWalkthroughError] = useState<string | null>(null);
  const [walkthroughNotice, setWalkthroughNotice] = useState<string | null>(null);

  // Walkthrough modal & playback state
  const [walkthroughPromptOpen, setWalkthroughPromptOpen] = useState(false);
  const [walkthroughCompletedOpen, setWalkthroughCompletedOpen] = useState(false);
  const [walkthroughActive, setWalkthroughActive] = useState(false);
  const [walkthroughStepIdx, setWalkthroughStepIdx] = useState(0);
  const [walkthroughPlaying, setWalkthroughPlaying] = useState(false);
  const [walkthroughMuted, setWalkthroughMuted] = useState(false);
  const [walkthroughSpeed, setWalkthroughSpeed] = useState<1 | 1.25>(1);
  const [walkthroughAudioTime, setWalkthroughAudioTime] = useState(0);
  const [walkthroughAudioDuration, setWalkthroughAudioDuration] = useState(0);
  const walkthroughAudioRef = useRef<HTMLAudioElement | null>(null);
  const walkthroughAdvanceTimerRef = useRef<number | null>(null);
  const walkthroughActiveRef = useRef(false);
  const walkthroughPlayingRef = useRef(false);
  const walkthroughMutedRef = useRef(false);
  const walkthroughSpeedRef = useRef<1 | 1.25>(1);
  const activeCueIdxRef = useRef<number>(-1);
  const pendingVisualTourStepRef = useRef<WalkthroughStep | null>(null);
  const visualScrollStartedRef = useRef(false);
  const visualTourFallbackTimerRef = useRef<number | null>(null);
  const promptedWalkthroughKeysRef = useRef<Set<string>>(new Set());
  const pendingPageMapResolverRef = useRef<
    ((payload: { pageTitle: string; elements: ExtractedPageElement[]; designProfile?: ExtractedDesignProfile }) => void) | null
  >(null);

  useEffect(() => {
    walkthroughActiveRef.current = walkthroughActive;
  }, [walkthroughActive]);

  useEffect(() => {
    walkthroughPlayingRef.current = walkthroughPlaying;
  }, [walkthroughPlaying]);

  useEffect(() => {
    walkthroughMutedRef.current = walkthroughMuted;
  }, [walkthroughMuted]);

  useEffect(() => {
    walkthroughSpeedRef.current = walkthroughSpeed;
  }, [walkthroughSpeed]);

  useEffect(() => {
    setPathInput(urlPath);
  }, [urlPath]);

  // Auto-scale stage measurement
  const stageRef = useRef<HTMLDivElement | null>(null);
  const iframeContainerRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [stageSize, setStageSize] = useState({ width: 960, height: 720 });
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [iframeLoadSlow, setIframeLoadSlow] = useState(false);
  const [iframeReloadNonce, setIframeReloadNonce] = useState(0);

  // Native desktop tab-capture (getDisplayMedia) cropped strictly to the iframe
  const [captureSupported, setCaptureSupported] = useState(false);
  const [captureReady, setCaptureReady] = useState(false);
  const [requestingCapture, setRequestingCapture] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const captureStreamRef = useRef<MediaStream | null>(null);
  const captureVideoRef = useRef<HTMLVideoElement | null>(null);
  const pendingSnapshotRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const supported =
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === "function");
    setCaptureSupported(supported);
    return () => {
      if (captureStreamRef.current) {
        captureStreamRef.current.getTracks().forEach((t) => t.stop());
        captureStreamRef.current = null;
      }
      if (captureVideoRef.current) {
        captureVideoRef.current.srcObject = null;
        captureVideoRef.current = null;
      }
    };
  }, []);

  const requestTabCapture = useCallback(async () => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getDisplayMedia !== "function"
    ) {
      return false;
    }
    if (captureStreamRef.current && captureStreamRef.current.active && captureVideoRef.current) {
      setCaptureReady(true);
      setCaptureError(null);
      return true;
    }

    setRequestingCapture(true);
    setCaptureError(null);
    try {
      const options: DisplayMediaStreamOptions & {
        preferCurrentTab?: boolean;
        selfBrowserSurface?: string;
        surfaceSwitching?: string;
      } = {
        video: { displaySurface: "browser" },
        audio: false,
        preferCurrentTab: true,
        selfBrowserSurface: "include",
        surfaceSwitching: "exclude",
      };
      const stream = await navigator.mediaDevices.getDisplayMedia(options);

      const track = stream.getVideoTracks()[0];
      if (!track) {
        stream.getTracks().forEach((t) => t.stop());
        setCaptureError("No video track returned. Please select this tab and click Allow.");
        return false;
      }

      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      await video.play();

      if (video.videoWidth === 0) {
        await new Promise<void>((resolve) => {
          const onMeta = () => {
            video.removeEventListener("loadedmetadata", onMeta);
            resolve();
          };
          video.addEventListener("loadedmetadata", onMeta);
          setTimeout(resolve, 600);
        });
      }

      track.addEventListener("ended", () => {
        captureStreamRef.current = null;
        if (captureVideoRef.current) {
          captureVideoRef.current.srcObject = null;
          captureVideoRef.current = null;
        }
        pendingSnapshotRef.current = null;
        setCaptureReady(false);
        setCaptureError("Screen capture stopped. Click Enable to resume placing pins.");
      });

      captureStreamRef.current = stream;
      captureVideoRef.current = video;
      setCaptureReady(true);
      setCaptureError(null);
      return true;
    } catch {
      setCaptureReady(false);
      setCaptureError(
        "Permission was cancelled. Click Enable Screenshot Capture and select this tab to place pins.",
      );
      return false;
    } finally {
      setRequestingCapture(false);
    }
  }, []);

  const captureIframeFrameFromTab = useCallback((): HTMLCanvasElement | null => {
    const video = captureVideoRef.current;
    const container = iframeContainerRef.current;
    if (
      !video ||
      !container ||
      video.readyState < 2 ||
      video.videoWidth <= 0 ||
      video.videoHeight <= 0
    ) {
      return null;
    }
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0 || window.innerWidth <= 0 || window.innerHeight <= 0) {
      return null;
    }

    const rx = video.videoWidth / window.innerWidth;
    const ry = video.videoHeight / window.innerHeight;
    const srcX = Math.max(0, Math.round(rect.left * rx));
    const srcY = Math.max(0, Math.round(rect.top * ry));
    const srcW = Math.min(video.videoWidth - srcX, Math.round(rect.width * rx));
    const srcH = Math.min(video.videoHeight - srcY, Math.round(rect.height * ry));
    if (srcW <= 0 || srcH <= 0) return null;

    const maxOutW = 1280;
    const outW = Math.min(maxOutW, srcW);
    const outH = Math.max(1, Math.round(outW * (srcH / srcW)));

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.drawImage(video, srcX, srcY, srcW, srcH, 0, 0, outW, outH);
    return canvas;
  }, []);

  // Restore client gate session from storage
  useEffect(() => {
    if (mode !== "client") return;
    try {
      const savedName = window.localStorage.getItem("supercraft_review_name") || "";
      const savedPin = window.sessionStorage.getItem(`supercraft_review_pin_${embedPublicKey}`) || "";
      if (savedName) setReviewerName(savedName);
      if (savedPin && savedName) {
        setPasscodeInput(savedPin);
        setGateUnlocked(true);
      }
    } catch {
      // Storage unavailable
    }
  }, [embedPublicKey, mode]);

  // Observe available stage dimensions for fixed 1400px / 768px / 390px scaling
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      setStageSize({
        width: el.clientWidth,
        height: el.clientHeight,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [gateUnlocked, isFullBrowse]);

  const { width: targetWidth, height: targetHeight } = VIEWPORT_DIMENSIONS[viewport];
  const scale = useMemo(() => {
    const availW = Math.max(280, stageSize.width - 32);
    const availH = Math.max(360, stageSize.height - 52);
    return Math.min(1, Math.max(0.24, Math.min(availW / targetWidth, availH / targetHeight)));
  }, [stageSize.height, stageSize.width, targetHeight, targetWidth]);

  const scaledWidth = Math.round(targetWidth * scale);
  const scaledHeight = Math.round(targetHeight * scale);

  const loadPins = useCallback(async () => {
    setLoadingPins(true);
    try {
      if (mode === "team") {
        const res = await fetch(`/api/projects/${projectId}/feedback`, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { pins?: PinItem[] };
        setPins(data.pins ?? []);
      } else {
        const res = await fetch(
          `/api/public/feedback?embed_key=${encodeURIComponent(embedPublicKey)}&includeResolved=1`,
          { cache: "no-store" },
        );
        if (!res.ok) return;
        const rawPins = (await res.json()) as PinItem[];
        const withComments = await Promise.all(
          rawPins.map(async (p) => {
            try {
              const cRes = await fetch(
                `/api/public/feedback/${p.id}/comments?embed_key=${encodeURIComponent(embedPublicKey)}`,
                { cache: "no-store" },
              );
              const comments = cRes.ok ? ((await cRes.json()) as PinComment[]) : [];
              return { ...p, comments };
            } catch {
              return { ...p, comments: [] };
            }
          }),
        );
        // Keep chronological order so pin #1, #2... stay stable
        setPins([...withComments].reverse());
      }
    } finally {
      setLoadingPins(false);
    }
  }, [embedPublicKey, mode, projectId]);

  useEffect(() => {
    if (gateUnlocked) {
      void loadPins();
    }
  }, [gateUnlocked, loadPins]);

  // Assign stable 1-based numbers across all pins
  const numberedPins = useMemo(() => {
    return pins.map((p, idx) => ({ ...p, number: idx + 1 }));
  }, [pins]);

  const openPinCount = useMemo(() => pins.filter((p) => p.status === "open").length, [pins]);

  const pagePaths = useMemo(() => {
    const set = new Set<string>(["/"]);
    set.add(normalizeCustomPath(urlPath));
    for (const p of pins) {
      if (p.urlPath) set.add(normalizeCustomPath(p.urlPath));
    }
    return Array.from(set);
  }, [pins, urlPath]);

  const currentPagePins = useMemo(() => {
    const activePath = normalizeCustomPath(urlPath);
    return numberedPins.filter((p) => {
      const matchesPage = normalizeCustomPath(p.urlPath || "/") === activePath;
      const matchesStatus = statusFilter === "all" ? true : p.status === statusFilter;
      return matchesPage && matchesStatus;
    });
  }, [numberedPins, statusFilter, urlPath]);

  const drawerPins = useMemo(() => {
    const activePath = normalizeCustomPath(urlPath);
    return numberedPins.filter((p) => {
      const matchesPage =
        scopeFilter === "all" ? true : normalizeCustomPath(p.urlPath || "/") === activePath;
      const matchesStatus = statusFilter === "all" ? true : p.status === statusFilter;
      return matchesPage && matchesStatus;
    });
  }, [numberedPins, scopeFilter, statusFilter, urlPath]);

  const postToIframe = useCallback((payload: Record<string, unknown>) => {
    const win = iframeRef.current?.contentWindow;
    if (win) {
      win.postMessage(payload, "*");
    }
  }, []);

  // Safeguard against race conditions where iframe finishes loading before React attaches listeners
  useEffect(() => {
    if (iframeLoaded) {
      setIframeLoadSlow(false);
      return;
    }
    setIframeLoadSlow(false);
    try {
      const doc = iframeRef.current?.contentDocument;
      if (doc && doc.readyState === "complete" && doc.body && doc.body.children.length > 0) {
        setIframeLoaded(true);
        return;
      }
    } catch {
      // ignore cross-document timing
    }
    const ping1 = window.setTimeout(() => {
      postToIframe({ type: "SC_PING" });
    }, 350);
    const ping2 = window.setTimeout(() => {
      postToIframe({ type: "SC_PING" });
    }, 1300);
    const slowTimer = window.setTimeout(() => {
      setIframeLoadSlow(true);
    }, 5500);
    return () => {
      window.clearTimeout(ping1);
      window.clearTimeout(ping2);
      window.clearTimeout(slowTimer);
    };
  }, [iframeLoaded, iframeReloadNonce, postToIframe, siteTarget, urlPath]);

  // Sync mode, pins, and visibility into the proxied iframe
  useEffect(() => {
    if (!iframeLoaded) return;
    postToIframe({ type: "SC_SET_MODE", mode: isFullBrowse || walkthroughActive ? "browse" : interactionMode });
  }, [iframeLoaded, interactionMode, isFullBrowse, postToIframe, walkthroughActive]);

  useEffect(() => {
    if (!iframeLoaded) return;
    postToIframe({ type: "SC_SET_SHOW_PINS", showPins: isFullBrowse || walkthroughActive ? false : showPins });
  }, [iframeLoaded, isFullBrowse, postToIframe, showPins, walkthroughActive]);

  useEffect(() => {
    if (!iframeLoaded) return;
    const mapped = currentPagePins
      .filter((p) => {
        const vp = (p.metadata?.viewport as string | undefined) || "desktop";
        return vp === viewport;
      })
      .map((p) => ({
        id: p.id,
        number: p.number,
        x: p.coordinates?.x ?? 0,
        y: p.coordinates?.y ?? 0,
        offsetX: p.coordinates?.offsetX,
        offsetY: p.coordinates?.offsetY,
        selector: p.selector,
        status: p.status,
        preview: p.commentText,
      }));
    postToIframe({ type: "SC_RENDER_PINS", pins: mapped, activePinId });
  }, [activePinId, currentPagePins, iframeLoaded, postToIframe, viewport]);

  // Listen to bridge events from iframe
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || typeof data !== "object") return;
      if (data.type === "SC_READY") {
        setIframeLoaded(true);
        if (walkthroughActiveRef.current && pendingVisualTourStepRef.current) {
          const pendingStep = pendingVisualTourStepRef.current;
          pendingVisualTourStepRef.current = null;
          if (visualTourFallbackTimerRef.current) {
            window.clearTimeout(visualTourFallbackTimerRef.current);
            visualTourFallbackTimerRef.current = null;
          }
          visualScrollStartedRef.current = false;
          postToIframe({ type: "SC_WALKTHROUGH_LOCK" });
          postToIframe({ type: "SC_WALKTHROUGH_VISUAL_PREPARE" });
          const audio = walkthroughAudioRef.current;
          if (audio && pendingStep.audioUrl) {
            audio.pause();
            audio.currentTime = 0;
            audio.src = pendingStep.audioUrl;
            audio.playbackRate = walkthroughSpeedRef.current;
            audio.muted = walkthroughMutedRef.current;
            if (walkthroughPlayingRef.current) {
              void audio.play().catch(() => {
                setWalkthroughPlaying(false);
              });
            }
          }
        }
      } else if (data.type === "SC_PAGE_MAP") {
        if (pendingPageMapResolverRef.current) {
          const resolve = pendingPageMapResolverRef.current;
          pendingPageMapResolverRef.current = null;
          resolve({
            pageTitle: typeof data.pageTitle === "string" ? data.pageTitle : "",
            elements: Array.isArray(data.elements) ? (data.elements as ExtractedPageElement[]) : [],
            designProfile:
              data.designProfile && typeof data.designProfile === "object"
                ? (data.designProfile as ExtractedDesignProfile)
                : undefined,
          });
        }
      } else if (data.type === "SC_PIN_CLICK") {
        if (walkthroughActiveRef.current) return;
        if (captureSupported && !captureReady) {
          return;
        }
        pendingSnapshotRef.current = captureIframeFrameFromTab();
        setPendingClick({
          x: data.x,
          y: data.y,
          offsetX: typeof data.offsetX === "number" ? data.offsetX : undefined,
          offsetY: typeof data.offsetY === "number" ? data.offsetY : undefined,
          clientX: data.clientX,
          clientY: data.clientY,
          scrollY: data.scrollY || 0,
          urlPath: normalizeCustomPath(data.urlPath || urlPath),
          wpPostId: data.wpPostId ?? null,
          elementStack: Array.isArray(data.elementStack) ? data.elementStack : [],
          selector: data.selector || "",
        });
        setNewCommentText("");
        setPendingAttachmentUrl(null);
      } else if (data.type === "SC_SELECT_PIN") {
        setActivePinId(data.id);
      } else if (data.type === "SC_NAVIGATE" && typeof data.path === "string") {
        setIframeLoaded(false);
        setPendingClick(null);
        pendingSnapshotRef.current = null;
        setUrlPath(normalizeCustomPath(data.path));
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [captureIframeFrameFromTab, captureReady, captureSupported, urlPath]);

  // Fetch walkthrough config for current page + target
  useEffect(() => {
    if (!gateUnlocked) return;
    let cancelled = false;
    setWalkthroughLoading(true);
    setWalkthroughError(null);
    setWalkthroughNotice(null);

    const normalized = normalizeCustomPath(urlPath);
    const endpoint =
      mode === "team"
        ? `/api/projects/${projectId}/walkthrough?path=${encodeURIComponent(normalized)}&target=${siteTarget}`
        : `/api/public/walkthrough?key=${encodeURIComponent(embedPublicKey)}&path=${encodeURIComponent(normalized)}&target=${siteTarget}`;

    fetch(endpoint)
      .then((res) => (res.ok ? res.json() : { walkthrough: null }))
      .then((json: { walkthrough?: ProjectWalkthrough | null }) => {
        if (cancelled) return;
        const wt = json.walkthrough ?? null;
        setWalkthrough(wt);
        setWalkthroughVoice(wt?.voice || DEFAULT_WALKTHROUGH_VOICE);
        setWalkthroughGuidance(wt?.guidanceNotes || "");
        setWalkthroughStepsDraft(wt?.steps ?? []);
      })
      .catch(() => {
        if (!cancelled) setWalkthrough(null);
      })
      .finally(() => {
        if (!cancelled) setWalkthroughLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [embedPublicKey, gateUnlocked, mode, projectId, siteTarget, urlPath]);

  // Show walkthrough invitation modal in client mode once unlocked & page loaded
  useEffect(() => {
    if (
      mode !== "client" ||
      !gateUnlocked ||
      !iframeLoaded ||
      walkthroughLoading ||
      !walkthrough?.enabled ||
      walkthrough.steps.length === 0 ||
      walkthroughActive
    ) {
      return;
    }
    const key = `${siteTarget}::${normalizeCustomPath(urlPath)}`;
    if (promptedWalkthroughKeysRef.current.has(key)) return;
    promptedWalkthroughKeysRef.current.add(key);
    setWalkthroughPromptOpen(true);
  }, [gateUnlocked, iframeLoaded, mode, siteTarget, urlPath, walkthrough, walkthroughActive, walkthroughLoading]);

  const stopWalkthroughAudio = useCallback(() => {
    if (walkthroughAdvanceTimerRef.current) {
      window.clearTimeout(walkthroughAdvanceTimerRef.current);
      walkthroughAdvanceTimerRef.current = null;
    }
    if (visualTourFallbackTimerRef.current) {
      window.clearTimeout(visualTourFallbackTimerRef.current);
      visualTourFallbackTimerRef.current = null;
    }
    pendingVisualTourStepRef.current = null;
    if (walkthroughAudioRef.current) {
      walkthroughAudioRef.current.pause();
      walkthroughAudioRef.current.currentTime = 0;
    }
  }, []);

  const exitWalkthrough = useCallback(
    (showCompletionModal = false) => {
      stopWalkthroughAudio();
      setIframeLoaded(true);
      setWalkthroughActive(false);
      setWalkthroughPlaying(false);
      postToIframe({ type: "SC_WALKTHROUGH_EXIT" });
      if (showCompletionModal && mode === "client") {
        setWalkthroughCompletedOpen(true);
      }
    },
    [mode, postToIframe, stopWalkthroughAudio],
  );

  const startWalkthrough = useCallback(() => {
    const activeSteps = walkthroughStepsDraft.length > 0 ? walkthroughStepsDraft : walkthrough?.steps ?? [];
    if (activeSteps.length === 0) return;
    stopWalkthroughAudio();
    setWalkthroughPromptOpen(false);
    setWalkthroughCompletedOpen(false);
    setPendingClick(null);
    pendingSnapshotRef.current = null;
    if (mode === "client") {
      setClientReviewOpen(false);
      setInteractionMode("browse");
    }
    setWalkthroughAudioTime(0);
    setWalkthroughAudioDuration(0);
    activeCueIdxRef.current = -1;
    setWalkthroughStepIdx(0);
    setWalkthroughActive(true);
    setWalkthroughPlaying(true);
    postToIframe({ type: "SC_WALKTHROUGH_LOCK" });
  }, [mode, postToIframe, stopWalkthroughAudio, walkthrough, walkthroughStepsDraft]);

  const activeWalkthroughSteps = useMemo(
    () => (walkthroughStepsDraft.length > 0 ? walkthroughStepsDraft : walkthrough?.steps ?? []),
    [walkthrough, walkthroughStepsDraft],
  );
  const currentWalkthroughStep = walkthroughActive ? activeWalkthroughSteps[walkthroughStepIdx] ?? null : null;

  // Movie-style full-sentence subtitles synced cleanly to audio progress
  const movieSubtitle = useMemo(() => {
    if (!currentWalkthroughStep?.script) return "";
    const rawSentences = currentWalkthroughStep.script
      .trim()
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (rawSentences.length === 0) return "";

    const lines: string[] = [];
    for (const sentence of rawSentences) {
      if (sentence.length <= 115) {
        lines.push(sentence);
      } else {
        const words = sentence.split(/\s+/);
        let acc = "";
        for (const w of words) {
          if (acc && (acc.length + 1 + w.length > 95)) {
            lines.push(acc);
            acc = w;
          } else {
            acc = acc ? `${acc} ${w}` : w;
          }
        }
        if (acc) lines.push(acc);
      }
    }

    const totalWeight = lines.reduce((sum, l) => sum + l.length + 6, 0) || 1;
    const estDuration =
      walkthroughAudioDuration > 0.5
        ? walkthroughAudioDuration
        : Math.max(4, currentWalkthroughStep.script.split(/\s+/).length * 0.36);
    const ratio = Math.max(0, Math.min(0.999, (walkthroughAudioTime + 0.08) / estDuration));

    let accWeight = 0;
    for (const line of lines) {
      accWeight += line.length + 6;
      if (ratio <= accWeight / totalWeight) {
        return line;
      }
    }
    return lines[lines.length - 1] ?? "";
  }, [currentWalkthroughStep, walkthroughAudioDuration, walkthroughAudioTime]);

  // Focus iframe element & play narration whenever walkthrough step changes
  useEffect(() => {
    if (!walkthroughActive || !currentWalkthroughStep) return;
    if (walkthroughAdvanceTimerRef.current) {
      window.clearTimeout(walkthroughAdvanceTimerRef.current);
      walkthroughAdvanceTimerRef.current = null;
    }
    if (visualTourFallbackTimerRef.current) {
      window.clearTimeout(visualTourFallbackTimerRef.current);
      visualTourFallbackTimerRef.current = null;
    }
    pendingVisualTourStepRef.current = null;

    const cues = currentWalkthroughStep.cues ?? [];
    const firstCue = cues[0];
    const startWithFirstCue = Boolean(
      firstCue &&
      (firstCue.atRatio ?? 0) <= 0.05 &&
      firstCue.selector &&
      firstCue.selector !== currentWalkthroughStep.selector,
    );
    activeCueIdxRef.current = startWithFirstCue ? 0 : -1;
    visualScrollStartedRef.current = false;
    setWalkthroughAudioTime(0);
    setWalkthroughAudioDuration(0);

    if (currentWalkthroughStep.specialMode === "visual-direction") {
      const audio = walkthroughAudioRef.current;
      if (audio) {
        audio.pause();
        audio.currentTime = 0;
      }
      const startTourNow = (step: WalkthroughStep) => {
        if (!walkthroughActiveRef.current) return;
        setIframeLoaded(true);
        pendingVisualTourStepRef.current = null;
        if (visualTourFallbackTimerRef.current) {
          window.clearTimeout(visualTourFallbackTimerRef.current);
          visualTourFallbackTimerRef.current = null;
        }
        visualScrollStartedRef.current = false;
        postToIframe({ type: "SC_WALKTHROUGH_LOCK" });
        postToIframe({ type: "SC_WALKTHROUGH_VISUAL_PREPARE" });
        const a = walkthroughAudioRef.current;
        if (a && step.audioUrl) {
          a.pause();
          a.currentTime = 0;
          a.src = step.audioUrl;
          a.playbackRate = walkthroughSpeedRef.current;
          a.muted = walkthroughMutedRef.current;
          if (walkthroughPlayingRef.current) {
            void a.play().catch(() => {
              setWalkthroughPlaying(false);
            });
          }
        }
      };

      pendingVisualTourStepRef.current = currentWalkthroughStep;
      const win = iframeRef.current?.contentWindow;
      if (win) {
        setIframeLoaded(false);
        try {
          win.location.reload();
        } catch {
          startTourNow(currentWalkthroughStep);
          return;
        }
        const stepSnapshot = currentWalkthroughStep;
        visualTourFallbackTimerRef.current = window.setTimeout(() => {
          if (pendingVisualTourStepRef.current?.id === stepSnapshot.id) {
            startTourNow(stepSnapshot);
          }
        }, 2600);
      } else {
        startTourNow(currentWalkthroughStep);
      }
      return;
    }

    postToIframe({
      type: "SC_WALKTHROUGH_FOCUS",
      selector: currentWalkthroughStep.selector,
      title: `${currentWalkthroughStep.order}. ${currentWalkthroughStep.title}`,
      cueSelector: startWithFirstCue ? firstCue?.selector : undefined,
      cueLabel: startWithFirstCue ? firstCue?.label : undefined,
      openSubmenu: startWithFirstCue ? Boolean(firstCue?.openSubmenu) : false,
    });

    const audio = walkthroughAudioRef.current;
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
    if (currentWalkthroughStep.audioUrl && walkthroughPlaying) {
      audio.src = currentWalkthroughStep.audioUrl;
      audio.playbackRate = walkthroughSpeed;
      audio.muted = walkthroughMuted;
      void audio.play().catch(() => {
        setWalkthroughPlaying(false);
      });
    } else if (currentWalkthroughStep.audioUrl) {
      audio.src = currentWalkthroughStep.audioUrl;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walkthroughActive, walkthroughStepIdx, currentWalkthroughStep?.id]);

  // Move cursor & highlight sub-elements (or trigger timed visual tour scroll) as audio progresses
  useEffect(() => {
    if (!walkthroughActive || !currentWalkthroughStep) return;
    if (currentWalkthroughStep.specialMode === "visual-direction") {
      if (!visualScrollStartedRef.current && walkthroughAudioDuration > 0.5) {
        const lower = (currentWalkthroughStep.script || "").toLowerCase();
        let triggerIdx = lower.indexOf("for the sites we build");
        if (triggerIdx < 0) triggerIdx = lower.indexOf("micro-animation");
        const scrollStartRatio =
          triggerIdx >= 0
            ? Math.max(0.12, Math.min(0.8, triggerIdx / Math.max(1, lower.length) - 0.02))
            : 0.45;
        const ratioNow = walkthroughAudioTime / walkthroughAudioDuration;
        if (ratioNow >= scrollStartRatio) {
          visualScrollStartedRef.current = true;
          const remainingMs = Math.max(
            3500,
            Math.round((walkthroughAudioDuration - walkthroughAudioTime) * 1000) - 250,
          );
          postToIframe({ type: "SC_WALKTHROUGH_VISUAL_SCROLL", durationMs: remainingMs });
        }
      }
      return;
    }
    const cues = currentWalkthroughStep.cues ?? [];
    if (cues.length === 0 || walkthroughAudioDuration <= 0.2) return;

    const ratio = (walkthroughAudioTime + 0.12) / walkthroughAudioDuration;
    let nextIdx = -1;
    for (let i = 0; i < cues.length; i++) {
      if (ratio >= (cues[i].atRatio ?? 0)) {
        nextIdx = i;
      }
    }
    if (nextIdx >= 0 && nextIdx !== activeCueIdxRef.current) {
      activeCueIdxRef.current = nextIdx;
      const cue = cues[nextIdx];
      if (cue) {
        postToIframe({
          type: "SC_WALKTHROUGH_CUE",
          selector: cue.selector,
          label: cue.label || currentWalkthroughStep.title,
          openSubmenu: Boolean(cue.openSubmenu),
        });
      }
    }
  }, [currentWalkthroughStep, postToIframe, walkthroughActive, walkthroughAudioDuration, walkthroughAudioTime]);

  // Sync mute, speed & play/pause on existing audio
  useEffect(() => {
    const audio = walkthroughAudioRef.current;
    if (!audio) return;
    audio.muted = walkthroughMuted;
    audio.playbackRate = walkthroughSpeed;
  }, [walkthroughMuted, walkthroughSpeed]);

  const toggleWalkthroughPlayPause = useCallback(() => {
    const audio = walkthroughAudioRef.current;
    if (!audio) return;
    if (walkthroughPlaying) {
      audio.pause();
      setWalkthroughPlaying(false);
    } else {
      if (currentWalkthroughStep?.audioUrl) {
        if (!audio.src) audio.src = currentWalkthroughStep.audioUrl;
        audio.playbackRate = walkthroughSpeed;
        audio.muted = walkthroughMuted;
        void audio.play().catch(() => { });
      }
      setWalkthroughPlaying(true);
    }
  }, [currentWalkthroughStep, walkthroughMuted, walkthroughPlaying, walkthroughSpeed]);

  const extractIframePageMap = useCallback(async () => {
    if (!iframeLoaded) {
      throw new Error("Wait for the website preview to finish loading first.");
    }
    return await new Promise<{
      pageTitle: string;
      elements: ExtractedPageElement[];
      designProfile?: ExtractedDesignProfile;
    }>((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        pendingPageMapResolverRef.current = null;
        reject(new Error("Timed out reading page sections from iframe. Reload the preview and try again."));
      }, 6000);
      pendingPageMapResolverRef.current = (payload) => {
        window.clearTimeout(timeout);
        resolve(payload);
      };
      postToIframe({ type: "SC_EXTRACT_PAGE_MAP" });
    });
  }, [iframeLoaded, postToIframe]);

  const handleGenerateWalkthrough = useCallback(
    async (enableAfterGenerate = false) => {
      setWalkthroughGenerating(true);
      setWalkthroughError(null);
      setWalkthroughNotice(null);
      setWalkthroughProgress({ percent: 8, message: "Scanning page sections & menus..." });
      try {
        const pageMap = await extractIframePageMap();
        setWalkthroughProgress({ percent: 20, message: "Sending page structure to AI..." });
        const res = await fetch(`/api/projects/${projectId}/walkthrough/generate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            urlPath: normalizeCustomPath(urlPath),
            siteTarget,
            pageTitle: pageMap.pageTitle,
            elements: pageMap.elements,
            designProfile: pageMap.designProfile,
            voice: walkthroughVoice,
            guidanceNotes: walkthroughGuidance,
            includeHeader: walkthroughIncludeHeader,
            includeVisualDirection: walkthroughIncludeVisualDirection,
            includeFooter: walkthroughIncludeFooter,
            enableAfterGenerate,
          }),
        });

        if (!res.ok) {
          const errJson = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(errJson?.error || "Unable to generate walkthrough.");
        }

        const reader = res.body?.getReader();
        if (!reader) {
          throw new Error("Streaming response unavailable.");
        }

        const decoder = new TextDecoder();
        let buffer = "";
        let finalWalkthrough: ProjectWalkthrough | null = null;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line) continue;
            const evt = JSON.parse(line) as {
              type: "progress" | "done" | "error";
              percent?: number;
              message?: string;
              walkthrough?: ProjectWalkthrough;
              error?: string;
            };
            if (evt.type === "error") {
              throw new Error(evt.error || "Unable to generate walkthrough.");
            }
            if (evt.type === "progress") {
              setWalkthroughProgress({
                percent: typeof evt.percent === "number" ? evt.percent : 50,
                message: evt.message || "Generating...",
              });
            }
            if (evt.type === "done" && evt.walkthrough) {
              setWalkthroughProgress({ percent: 100, message: "Walkthrough ready!" });
              finalWalkthrough = evt.walkthrough;
            }
          }
        }

        if (!finalWalkthrough) {
          throw new Error("Walkthrough generation did not return a result.");
        }

        setWalkthrough(finalWalkthrough);
        setWalkthroughStepsDraft(finalWalkthrough.steps);
        setWalkthroughNotice(
          finalWalkthrough.enabled
            ? "Walkthrough generated & turned ON for clients!"
            : "Walkthrough ready! Preview it or turn the toggle ON.",
        );
      } catch (err) {
        setWalkthroughError(err instanceof Error ? err.message : "Failed to generate walkthrough.");
        setWalkthroughNotice(null);
      } finally {
        setWalkthroughGenerating(false);
        window.setTimeout(() => setWalkthroughProgress(null), 1200);
      }
    },
    [
      extractIframePageMap,
      projectId,
      siteTarget,
      urlPath,
      walkthroughGuidance,
      walkthroughIncludeFooter,
      walkthroughIncludeHeader,
      walkthroughIncludeVisualDirection,
      walkthroughVoice,
    ],
  );

  const handleToggleWalkthroughEnabled = useCallback(
    async (nextEnabled: boolean) => {
      if (nextEnabled && walkthroughStepsDraft.length === 0) {
        await handleGenerateWalkthrough(true);
        return;
      }
      setWalkthroughSaving(true);
      setWalkthroughError(null);
      try {
        const res = await fetch(`/api/projects/${projectId}/walkthrough`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            urlPath: normalizeCustomPath(urlPath),
            siteTarget,
            enabled: nextEnabled,
          }),
        });
        const json = (await res.json()) as { walkthrough?: ProjectWalkthrough; error?: string };
        if (!res.ok || !json.walkthrough) {
          throw new Error(json.error || "Failed to update walkthrough.");
        }
        setWalkthrough(json.walkthrough);
        setWalkthroughNotice(
          nextEnabled
            ? "Walkthrough turned ON for clients viewing this page."
            : "Walkthrough turned OFF for this page.",
        );
      } catch (err) {
        setWalkthroughError(err instanceof Error ? err.message : "Unable to toggle walkthrough.");
      } finally {
        setWalkthroughSaving(false);
      }
    },
    [handleGenerateWalkthrough, projectId, siteTarget, urlPath, walkthroughStepsDraft.length],
  );

  const handleSaveWalkthroughEdits = useCallback(
    async (resynthesizeAudio: boolean) => {
      setWalkthroughSaving(true);
      setWalkthroughError(null);
      setWalkthroughNotice(
        resynthesizeAudio ? "Saving & re-synthesizing voice..." : "Saving walkthrough changes...",
      );
      try {
        const res = await fetch(`/api/projects/${projectId}/walkthrough`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            urlPath: normalizeCustomPath(urlPath),
            siteTarget,
            voice: walkthroughVoice,
            guidanceNotes: walkthroughGuidance,
            steps: walkthroughStepsDraft,
            resynthesizeAudio,
          }),
        });
        const json = (await res.json()) as { walkthrough?: ProjectWalkthrough; error?: string };
        if (!res.ok || !json.walkthrough) {
          throw new Error(json.error || "Failed to save walkthrough.");
        }
        setWalkthrough(json.walkthrough);
        setWalkthroughStepsDraft(json.walkthrough.steps);
        setWalkthroughNotice(resynthesizeAudio ? "Saved & voice updated." : "Saved.");
      } catch (err) {
        setWalkthroughError(err instanceof Error ? err.message : "Unable to save walkthrough.");
        setWalkthroughNotice(null);
      } finally {
        setWalkthroughSaving(false);
      }
    },
    [projectId, siteTarget, urlPath, walkthroughGuidance, walkthroughStepsDraft, walkthroughVoice],
  );

  const handleDeleteWalkthrough = useCallback(async () => {
    if (!window.confirm("Delete the saved walkthrough and voice files for this page?")) {
      return;
    }
    setWalkthroughSaving(true);
    setWalkthroughError(null);
    setWalkthroughNotice(null);
    try {
      const normalized = normalizeCustomPath(urlPath);
      const res = await fetch(
        `/api/projects/${projectId}/walkthrough?path=${encodeURIComponent(normalized)}&target=${siteTarget}`,
        { method: "DELETE" },
      );
      const json = (await res.json().catch(() => null)) as { deleted?: boolean; error?: string } | null;
      if (!res.ok) {
        throw new Error(json?.error || "Failed to delete walkthrough.");
      }
      if (walkthroughActiveRef.current) {
        exitWalkthrough(false);
      }
      setWalkthrough(null);
      setWalkthroughStepsDraft([]);
      setWalkthroughNotice("Walkthrough deleted.");
    } catch (err) {
      setWalkthroughError(err instanceof Error ? err.message : "Unable to delete walkthrough.");
    } finally {
      setWalkthroughSaving(false);
    }
  }, [exitWalkthrough, projectId, siteTarget, urlPath]);

  // Clean up walkthrough state when navigating between pages
  useEffect(() => {
    if (walkthroughActive) {
      exitWalkthrough(false);
    }
    setWalkthroughPromptOpen(false);
    setWalkthroughCompletedOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlPath, siteTarget]);

  // Keyboard shortcuts: C = Comment, B = Browse, Esc = cancel pending pin
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isFullBrowse) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "c" || e.key === "C") setInteractionMode("comment");
      if (e.key === "b" || e.key === "B") {
        setInteractionMode("browse");
        setPendingClick(null);
        pendingSnapshotRef.current = null;
      }
      if (e.key === "Escape") {
        setPendingClick(null);
        pendingSnapshotRef.current = null;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isFullBrowse]);

  /**
   * Captures ONLY the currently settled viewport inside the iframe around the clicked pin
   * (GSAP ScrollTrigger elements are already settled at this scroll position), stamps the pin
   * number onto the exact clicked coordinate, and uploads to Supabase Storage.
   */
  const capturePinViewportScreenshot = useCallback(
    async (click: PendingPinClick, pinNumber: number): Promise<string | null> => {
      const tabCanvas = pendingSnapshotRef.current || captureIframeFrameFromTab();
      pendingSnapshotRef.current = null;
      if (tabCanvas) {
        try {
          const out = document.createElement("canvas");
          out.width = tabCanvas.width;
          out.height = tabCanvas.height;
          const ctx = out.getContext("2d");
          if (ctx) {
            ctx.drawImage(tabCanvas, 0, 0);
            const iframeWin = iframeRef.current?.contentWindow;
            const vpH = iframeWin?.innerHeight || targetHeight;
            const nx = Math.max(0, Math.min(1, click.clientX / targetWidth));
            const ny = Math.max(0, Math.min(1, click.clientY / vpH));
            const px = nx * out.width;
            const py = ny * out.height;
            const radius = Math.max(13, Math.round(out.width * 0.015));

            ctx.save();
            ctx.beginPath();
            ctx.arc(px, py, radius, 0, Math.PI * 2);
            ctx.fillStyle = "#a3b840";
            ctx.fill();
            ctx.lineWidth = Math.max(2, Math.round(radius * 0.18));
            ctx.strokeStyle = "#111310";
            ctx.stroke();

            ctx.fillStyle = "#111310";
            ctx.font = `bold ${Math.max(11, Math.round(radius * 0.85))}px sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(String(pinNumber), px, py + 0.5);
            ctx.restore();

            const blob = await new Promise<Blob | null>((resolve) =>
              out.toBlob(resolve, "image/jpeg", 0.88),
            );
            if (blob) {
              const form = new FormData();
              form.append("embed_key", embedPublicKey);
              form.append("file", new File([blob], `pin-${pinNumber}.jpg`, { type: "image/jpeg" }));
              const uploadRes = await fetch("/api/public/feedback/upload", {
                method: "POST",
                body: form,
              });
              if (uploadRes.ok) {
                const json = (await uploadRes.json()) as { url?: string };
                if (json.url) return json.url;
              }
            }
          }
        } catch (err) {
          console.warn("[VisualCommenter] Tab capture upload failed, falling back to DOM capture:", err);
        }
      }

      const restorations: Array<{
        el: HTMLImageElement;
        src: string | null;
        srcset: string | null;
        sizes: string | null;
      }> = [];
      const styleRestorations: Array<{
        el: HTMLElement;
        prop: string;
        value: string;
        priority: string;
      }> = [];
      try {
        const iframeWin = iframeRef.current?.contentWindow;
        const iframeDoc = iframeRef.current?.contentDocument;
        if (!iframeWin || !iframeDoc?.body) return null;

        const vpWidth = targetWidth;
        const vpHeight = iframeWin.innerHeight || targetHeight;

        // Clear any hover dashed outline before capture
        const hoverEls = Array.from(iframeDoc.querySelectorAll(".sc-hover-outline"));
        for (const el of hoverEls) {
          el.classList.remove("sc-hover-outline");
        }

        // Collect visible cross-origin <img> elements near the current viewport
        const imgEls = Array.from(iframeDoc.querySelectorAll("img"));
        const visibleImgs = imgEls.filter((img) => {
          const r = img.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) return false;
          if (r.bottom < -120 || r.top > vpHeight + 120) return false;
          const activeSrc = img.currentSrc || img.getAttribute("src") || img.src || "";
          if (!activeSrc.startsWith("http://") && !activeSrc.startsWith("https://")) return false;
          try {
            return new URL(activeSrc).origin !== window.location.origin;
          } catch {
            return false;
          }
        });

        // Collect visible CSS background-image URLs, sticky/fixed elements, and 100vh containers
        const bgTargets: Array<{ el: HTMLElement; computedBg: string }> = [];
        const heightTargets: Array<{ el: HTMLElement; heightPx: number }> = [];
        const stickyTargets: Array<{ el: HTMLElement; rect: DOMRect }> = [];
        const fixedTargets: Array<{ el: HTMLElement; rect: DOMRect }> = [];
        const uniqueUrls = new Set<string>(
          visibleImgs
            .map((img) => img.currentSrc || img.getAttribute("src") || img.src || "")
            .filter(Boolean),
        );

        const bodyEls = Array.from(iframeDoc.body.querySelectorAll("*"));
        for (const node of bodyEls) {
          const r = node.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) continue;
          if (r.bottom < -150 || r.top > vpHeight + 150) continue;

          if (
            r.height >= 120 &&
            node.matches &&
            node.matches("section, main, header, .elementor-element, .e-con")
          ) {
            heightTargets.push({ el: node as HTMLElement, heightPx: Math.round(r.height) });
          }

          const cs = iframeWin.getComputedStyle(node);
          if (cs.position === "sticky") {
            stickyTargets.push({ el: node as HTMLElement, rect: r });
          } else if (cs.position === "fixed") {
            fixedTargets.push({ el: node as HTMLElement, rect: r });
          }

          const bgImage = cs.backgroundImage;
          if (bgImage && bgImage !== "none" && bgImage.includes("url(")) {
            const matches = Array.from(bgImage.matchAll(/url\(["']?(https?:\/\/[^"')]+)["']?\)/gi));
            let hasCrossOrigin = false;
            for (const m of matches) {
              const rawUrl = m[1];
              try {
                if (new URL(rawUrl).origin !== window.location.origin) {
                  uniqueUrls.add(rawUrl);
                  hasCrossOrigin = true;
                }
              } catch {
                // Ignore malformed URL
              }
            }
            if (hasCrossOrigin) {
              bgTargets.push({ el: node as HTMLElement, computedBg: bgImage });
            }
          }
        }

        const urlToDataMap = new Map<string, string>();
        await Promise.all(
          Array.from(uniqueUrls).map(async (u) => {
            const dataUrl = await fetchProxiedAssetAsDataUrl(embedPublicKey, u);
            if (dataUrl) {
              urlToDataMap.set(u, dataUrl);
            }
          }),
        );

        let fullCanvas: HTMLCanvasElement | null = null;
        let freezeStyleEl: HTMLStyleElement | null = null;
        try {
          freezeStyleEl = iframeDoc.createElement("style");
          freezeStyleEl.id = "sc-freeze-capture";
          freezeStyleEl.textContent =
            "*, *::before, *::after { animation: none !important; transition: none !important; }";
          (iframeDoc.head || iframeDoc.documentElement).appendChild(freezeStyleEl);

          for (const img of visibleImgs) {
            const activeSrc = img.currentSrc || img.getAttribute("src") || img.src || "";
            const inlined = urlToDataMap.get(activeSrc);
            if (!inlined) continue;
            restorations.push({
              el: img,
              src: img.getAttribute("src"),
              srcset: img.getAttribute("srcset"),
              sizes: img.getAttribute("sizes"),
            });
            img.removeAttribute("srcset");
            img.removeAttribute("sizes");
            img.setAttribute("src", inlined);
          }

          for (const { el, computedBg } of bgTargets) {
            const replacedBg = computedBg.replace(
              /url\(["']?(https?:\/\/[^"')]+)["']?\)/gi,
              (full, u: string) => {
                const inlined = urlToDataMap.get(u);
                return inlined ? `url("${inlined}")` : full;
              },
            );
            if (replacedBg !== computedBg) {
              styleRestorations.push({
                el,
                prop: "background-image",
                value: el.style.getPropertyValue("background-image"),
                priority: el.style.getPropertyPriority("background-image"),
              });
              el.style.setProperty("background-image", replacedBg, "important");
            }
          }

          for (const { el, heightPx } of heightTargets) {
            styleRestorations.push(
              {
                el,
                prop: "height",
                value: el.style.getPropertyValue("height"),
                priority: el.style.getPropertyPriority("height"),
              },
              {
                el,
                prop: "min-height",
                value: el.style.getPropertyValue("min-height"),
                priority: el.style.getPropertyPriority("min-height"),
              },
            );
            el.style.setProperty("height", `${heightPx}px`, "important");
            el.style.setProperty("min-height", `${heightPx}px`, "important");
          }

          const saveAndSetStyle = (el: HTMLElement, prop: string, val: string) => {
            styleRestorations.push({
              el,
              prop,
              value: el.style.getPropertyValue(prop),
              priority: el.style.getPropertyPriority(prop),
            });
            el.style.setProperty(prop, val, "important");
          };

          // Freeze visible sticky elements at their exact live scroll offset
          for (const { el, rect } of stickyTargets) {
            saveAndSetStyle(el, "position", "relative");
            saveAndSetStyle(el, "top", "0px");
            saveAndSetStyle(el, "left", "0px");
            const naturalRect = el.getBoundingClientRect();
            const shiftY = Math.round(rect.top - naturalRect.top);
            const shiftX = Math.round(rect.left - naturalRect.left);
            el.style.setProperty("top", `${shiftY}px`, "important");
            el.style.setProperty("left", `${shiftX}px`, "important");
            saveAndSetStyle(el, "bottom", "auto");
            saveAndSetStyle(el, "right", "auto");
          }

          // Freeze visible fixed elements relative to the translated clonedBody
          for (const { el, rect } of fixedTargets) {
            saveAndSetStyle(el, "position", "fixed");
            saveAndSetStyle(el, "top", `${Math.round(rect.top + click.scrollY)}px`);
            saveAndSetStyle(el, "left", `${Math.round(rect.left)}px`);
            saveAndSetStyle(el, "width", `${Math.round(rect.width)}px`);
            saveAndSetStyle(el, "height", `${Math.round(rect.height)}px`);
            saveAndSetStyle(el, "bottom", "auto");
            saveAndSetStyle(el, "right", "auto");
          }

          const rawBg = iframeWin.getComputedStyle(iframeDoc.body).backgroundColor;
          const bgColor =
            rawBg && rawBg !== "transparent" && rawBg !== "rgba(0, 0, 0, 0)" ? rawBg : "#ffffff";

          const capturePromise = toCanvas(iframeDoc.body, {
            width: vpWidth,
            height: vpHeight,
            pixelRatio: 1,
            skipFonts: true,
            cacheBust: false,
            backgroundColor: bgColor,
            imagePlaceholder: TRANSPARENT_PIXEL_PNG,
            filter: (node) => {
              if (node && node.nodeType === 1) {
                const el = node as Element;
                const tag = el.tagName.toUpperCase();
                if (
                  el.id === "sc-pin-layer" ||
                  el.id === "sc-freeze-capture" ||
                  tag === "SCRIPT" ||
                  tag === "NOSCRIPT" ||
                  tag === "IFRAME" ||
                  tag === "VIDEO"
                ) {
                  return false;
                }
                const cs = iframeWin.getComputedStyle(el);
                if (
                  cs.display === "none" ||
                  cs.visibility === "hidden" ||
                  parseFloat(cs.opacity || "1") <= 0.02
                ) {
                  return false;
                }
                if (tag === "IMG") {
                  const r = el.getBoundingClientRect();
                  if (r.width <= 0 || r.height <= 0 || r.bottom < -150 || r.top > vpHeight + 150) {
                    return false;
                  }
                }
              }
              return true;
            },
            style: {
              height: `${Math.max(vpHeight, iframeDoc.body.scrollHeight)}px`,
              overflow: "visible",
              transform: `translateY(-${click.scrollY}px)`,
              transformOrigin: "top left",
            },
          });

          const timeoutPromise = new Promise<null>((resolve) =>
            setTimeout(() => resolve(null), 9000),
          );
          fullCanvas = await Promise.race([capturePromise, timeoutPromise]);
        } finally {
          if (freezeStyleEl && freezeStyleEl.parentNode) {
            freezeStyleEl.parentNode.removeChild(freezeStyleEl);
          }
          for (const item of restorations) {
            if (item.src === null) item.el.removeAttribute("src");
            else item.el.setAttribute("src", item.src);
            if (item.srcset === null) item.el.removeAttribute("srcset");
            else item.el.setAttribute("srcset", item.srcset);
            if (item.sizes === null) item.el.removeAttribute("sizes");
            else item.el.setAttribute("sizes", item.sizes);
          }
          for (let i = styleRestorations.length - 1; i >= 0; i--) {
            const s = styleRestorations[i];
            if (s.value) {
              s.el.style.setProperty(s.prop, s.value, s.priority);
            } else {
              s.el.style.removeProperty(s.prop);
            }
          }
        }

        if (!fullCanvas) return null;

        // Crop a focused 880x560 region around the clicked viewport coordinate
        const cropW = Math.min(880, vpWidth);
        const cropH = Math.min(560, vpHeight);
        const sx = Math.max(0, Math.min(vpWidth - cropW, click.clientX - cropW / 2));
        const sy = Math.max(0, Math.min(vpHeight - cropH, click.clientY - cropH / 2));

        const out = document.createElement("canvas");
        out.width = cropW;
        out.height = cropH;
        const ctx = out.getContext("2d");
        if (!ctx) return null;

        ctx.drawImage(fullCanvas, sx, sy, cropW, cropH, 0, 0, cropW, cropH);

        // Stamp numbered pin marker at exact clicked spot
        const px = click.clientX - sx;
        const py = click.clientY - sy;
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, 16, 0, Math.PI * 2);
        ctx.fillStyle = "#a3b840";
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#111310";
        ctx.stroke();

        ctx.fillStyle = "#111310";
        ctx.font = "bold 13px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(pinNumber), px, py + 0.5);
        ctx.restore();

        const blob = await new Promise<Blob | null>((resolve) =>
          out.toBlob(resolve, "image/jpeg", 0.84),
        );
        if (!blob) return null;

        const form = new FormData();
        form.append("embed_key", embedPublicKey);
        form.append("file", new File([blob], `pin-${pinNumber}.jpg`, { type: "image/jpeg" }));

        const uploadRes = await fetch("/api/public/feedback/upload", {
          method: "POST",
          body: form,
        });
        if (!uploadRes.ok) return null;
        const json = (await uploadRes.json()) as { url?: string };
        return json.url || null;
      } catch (err) {
        console.warn("[VisualCommenter] Pin screenshot capture failed:", err);
        return null;
      }
    },
    [captureIframeFrameFromTab, embedPublicKey, targetHeight, targetWidth],
  );

  const handleUploadExtraImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAttachment(true);
    try {
      const form = new FormData();
      form.append("embed_key", embedPublicKey);
      form.append("file", file);
      const res = await fetch("/api/public/feedback/upload", { method: "POST", body: form });
      if (res.ok) {
        const json = (await res.json()) as { url?: string };
        if (json.url) setPendingAttachmentUrl(json.url);
      }
    } finally {
      setUploadingAttachment(false);
    }
  };

  const handleSubmitPin = async (e: FormEvent) => {
    e.preventDefault();
    if (!pendingClick || !newCommentText.trim() || submittingPin) return;
    setSubmittingPin(true);
    try {
      const nextPinNumber = pins.length + 1;
      const pinScreenshotUrl = await capturePinViewportScreenshot(pendingClick, nextPinNumber);

      const res = await fetch("/api/public/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          embedKey: embedPublicKey,
          passcode: mode === "client" ? passcodeInput : activePasscode,
          commentText: newCommentText.trim(),
          selector: pendingClick.selector || null,
          coordinates: {
            x: pendingClick.x,
            y: pendingClick.y,
            offsetX: pendingClick.offsetX,
            offsetY: pendingClick.offsetY,
            scrollY: pendingClick.scrollY,
          },
          urlPath: normalizeCustomPath(pendingClick.urlPath || "/"),
          author: reviewerName.trim() || "Client",
          priority: "low",
          imageUrls: pendingAttachmentUrl ? [pendingAttachmentUrl] : [],
          metadata: {
            viewport,
            canonicalWidth: targetWidth,
            wpPostId: pendingClick.wpPostId,
            elementStack: pendingClick.elementStack,
            pinScreenshotUrl,
          },
        }),
      });

      if (res.ok) {
        const created = (await res.json()) as PinItem;
        setPins((prev) => [...prev, { ...created, comments: [] }]);
        setActivePinId(created.id);
        setPendingClick(null);
        setNewCommentText("");
        setPendingAttachmentUrl(null);
        setStatusFilter("open");
      }
    } finally {
      setSubmittingPin(false);
    }
  };

  const handleSendReply = async (pinId: string) => {
    const text = (replyDrafts[pinId] || "").trim();
    if (!text || sendingReplyId) return;
    setSendingReplyId(pinId);
    try {
      const res =
        mode === "team"
          ? await fetch(`/api/projects/${projectId}/feedback`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              feedbackId: pinId,
              body: text,
              authorName: reviewerName.trim() || "Supercraft Team",
            }),
          })
          : await fetch(`/api/public/feedback/${pinId}/comments`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              embedKey: embedPublicKey,
              authorType: "client",
              authorName: reviewerName.trim() || "Client",
              body: text,
            }),
          });

      if (res.ok) {
        const created = (await res.json()) as PinComment;
        setPins((prev) =>
          prev.map((p) =>
            p.id === pinId ? { ...p, comments: [...(p.comments ?? []), created] } : p,
          ),
        );
        setReplyDrafts((prev) => ({ ...prev, [pinId]: "" }));
      }
    } finally {
      setSendingReplyId(null);
    }
  };

  const handleToggleStatus = async (pin: PinItem) => {
    const nextStatus = pin.status === "resolved" ? "open" : "resolved";
    const res =
      mode === "team"
        ? await fetch(`/api/projects/${projectId}/feedback`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ feedbackId: pin.id, status: nextStatus }),
        })
        : await fetch(`/api/public/feedback/${pin.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ embedKey: embedPublicKey, status: nextStatus }),
        });

    if (res.ok) {
      setPins((prev) => prev.map((p) => (p.id === pin.id ? { ...p, status: nextStatus } : p)));
    }
  };

  const handleDeletePin = async (pinId: string) => {
    if (mode !== "team") return;
    const res = await fetch(
      `/api/projects/${projectId}/feedback?feedbackId=${encodeURIComponent(pinId)}`,
      { method: "DELETE" },
    );
    if (res.ok) {
      setPins((prev) => prev.filter((p) => p.id !== pinId));
      if (activePinId === pinId) setActivePinId(null);
    }
  };

  const handleFocusPin = (pin: PinItem) => {
    setActivePinId(pin.id);
    const pinVp = (pin.metadata?.viewport as ViewportMode | undefined) || "desktop";
    if (pinVp !== viewport) setViewport(pinVp);
    const pinPath = normalizeCustomPath(pin.urlPath || "/");
    if (pinPath !== normalizeCustomPath(urlPath)) {
      setIframeLoaded(false);
      setUrlPath(pinPath);
      return;
    }
    postToIframe({
      type: "SC_FOCUS_PIN",
      id: pin.id,
      selector: pin.selector,
      x: pin.coordinates?.x ?? 0,
      y: pin.coordinates?.y ?? 0,
      offsetX: pin.coordinates?.offsetX,
      offsetY: pin.coordinates?.offsetY,
      scrollY: pin.coordinates?.scrollY,
    });
  };

  const handleVerifyGate = async (e: FormEvent) => {
    e.preventDefault();
    if (!reviewerName.trim()) {
      setGateError("Please enter your name.");
      return;
    }
    if (!passcodeInput.trim()) {
      setGateError("Please enter the 4-digit passcode.");
      return;
    }
    setVerifyingGate(true);
    setGateError(null);
    try {
      const res = await fetch("/api/public/feedback/verify-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          embedKey: embedPublicKey,
          passcode: passcodeInput.trim(),
        }),
      });
      const json = (await res.json()) as { valid?: boolean; error?: string };
      if (!res.ok || !json.valid) {
        setGateError(json.error || "Invalid passcode.");
        return;
      }
      try {
        window.localStorage.setItem("supercraft_review_name", reviewerName.trim());
        window.sessionStorage.setItem(
          `supercraft_review_pin_${embedPublicKey}`,
          passcodeInput.trim(),
        );
      } catch {
        // Ignore storage errors
      }
      setGateUnlocked(true);
    } finally {
      setVerifyingGate(false);
    }
  };

  const handleSavePasscode = async () => {
    const trimmed = passcodeDraft.trim();
    if (trimmed.length < 4 || trimmed.length > 12 || savingPasscode) return;
    setSavingPasscode(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/feedback`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ feedbackPasscode: trimmed }),
      });
      if (res.ok) {
        const data = (await res.json()) as { feedbackPasscode?: string };
        const saved = data.feedbackPasscode || trimmed;
        setActivePasscode(saved);
        setPasscodeDraft(saved);
        setPasscodeSaved(true);
        setTimeout(() => setPasscodeSaved(false), 1500);
      }
    } finally {
      setSavingPasscode(false);
    }
  };

  const handleExportPdf = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/feedback/export/pdf?status=${encodeURIComponent(statusFilter)}`,
      );
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${projectName.replace(/[\\/:*?"<>|]+/g, "-")} - Visual Feedback.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setExportingPdf(false);
    }
  };

  const shareBaseUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/review/${embedPublicKey}`
      : `/review/${embedPublicKey}`;
  const includeSharePath = sharePathMode === "current" && urlPath !== "/";
  const sharePathQuery = includeSharePath ? `&path=${encodeURIComponent(urlPath)}` : "";
  const liveShareUrl = `${shareBaseUrl}?env=live${sharePathQuery}`;
  const stagingShareUrl = `${shareBaseUrl}?env=staging${sharePathQuery}`;
  const defaultShareUrl = includeSharePath
    ? `${shareBaseUrl}?path=${encodeURIComponent(urlPath)}`
    : shareBaseUrl;
  const proxySrc = `/api/review-proxy?key=${encodeURIComponent(embedPublicKey)}&target=${siteTarget}&path=${encodeURIComponent(urlPath)}`;
  const needsDesktopCapture =
    !isFullBrowse && interactionMode === "comment" && captureSupported && !captureReady;

  return (
    <div className="relative flex h-screen flex-col overflow-hidden bg-[#111310] text-[#e8eae0]">
      {/* Top Toolbar */}
      {!isFullBrowse && (
        <header className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 bg-[#171914] px-3.5 py-2.5">
          {/* Left: Back + Project + Staging/Live + Page Switcher */}
          <div className="flex min-w-0 items-center gap-2.5">
            {mode === "team" && backHref ? (
              <Link
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 py-1.5 text-xs font-semibold text-white/75 transition hover:border-[#a3b840]/40 hover:text-white"
                href={backHref}
              >
                <ArrowLeft size={14} />
                Project
              </Link>
            ) : null}

            <span className="truncate text-sm font-bold text-[#f3f4ec]">{projectName}</span>

            {mode === "team" && hasStaging && hasLive ? (
              <div className="flex items-center rounded-lg border border-white/10 bg-[#111310] p-0.5 text-[11px]">
                <button
                  className={`rounded-md px-2 py-1 font-semibold transition ${siteTarget === "staging"
                    ? "bg-[#a3b840] text-[#111310]"
                    : "text-white/60 hover:text-white"
                    }`}
                  onClick={() => {
                    setIframeLoaded(false);
                    setSiteTarget("staging");
                  }}
                  type="button"
                >
                  Staging
                </button>
                <button
                  className={`rounded-md px-2 py-1 font-semibold transition ${siteTarget === "live"
                    ? "bg-[#a3b840] text-[#111310]"
                    : "text-white/60 hover:text-white"
                    }`}
                  onClick={() => {
                    setIframeLoaded(false);
                    setSiteTarget("live");
                  }}
                  type="button"
                >
                  Live
                </button>
              </div>
            ) : null}

            {mode === "team" ? (
              <div className="hidden items-center gap-1.5 sm:flex">
                <form
                  className="flex items-center overflow-hidden rounded-lg border border-white/10 bg-[#111310]"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const next = normalizeCustomPath(pathInput);
                    setPathInput(next);
                    if (next !== normalizeCustomPath(urlPath)) {
                      setIframeLoaded(false);
                      setPendingClick(null);
                      setUrlPath(next);
                    }
                  }}
                >
                  <input
                    aria-label="Custom page path"
                    className="w-36 bg-transparent px-2.5 py-1.5 font-mono text-xs text-white/85 placeholder:text-white/30 focus:outline-none md:w-44"
                    onChange={(e) => setPathInput(e.target.value)}
                    placeholder="/custom-page"
                    title="Enter a relative path (e.g. /orb2027) or paste a full page URL"
                    type="text"
                    value={pathInput}
                  />
                  <button
                    className="border-l border-white/10 bg-white/5 px-2 py-1.5 text-[11px] font-semibold text-white/75 transition hover:bg-[#a3b840] hover:text-[#111310]"
                    type="submit"
                  >
                    Go
                  </button>
                </form>

                {pagePaths.length > 1 && (
                  <select
                    aria-label="Jump to pinned page"
                    className="max-w-44 rounded-lg border border-white/10 bg-[#111310] px-2 py-1.5 font-mono text-xs text-white/85 outline-none"
                    onChange={(e) => {
                      const next = normalizeCustomPath(e.target.value);
                      setIframeLoaded(false);
                      setPendingClick(null);
                      setUrlPath(next);
                    }}
                    value={normalizeCustomPath(urlPath)}
                  >
                    {pagePaths.map((p) => {
                      const count = pins.filter(
                        (pin) => normalizeCustomPath(pin.urlPath || "/") === p && pin.status === "open",
                      ).length;
                      return (
                        <option key={p} value={p}>
                          {p} ({count} open)
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>
            ) : (
              <select
                aria-label="Current page path"
                className="hidden rounded-lg border border-white/10 bg-[#111310] px-2.5 py-1.5 font-mono text-xs text-white/85 outline-none sm:block"
                onChange={(e) => {
                  const next = normalizeCustomPath(e.target.value);
                  setIframeLoaded(false);
                  setPendingClick(null);
                  setUrlPath(next);
                }}
                value={normalizeCustomPath(urlPath)}
              >
                {pagePaths.map((p) => {
                  const count = pins.filter(
                    (pin) => normalizeCustomPath(pin.urlPath || "/") === p && pin.status === "open",
                  ).length;
                  return (
                    <option key={p} value={p}>
                      {p} ({count} open)
                    </option>
                  );
                })}
              </select>
            )}
          </div>

          {/* Center: Mode Toggle + Fixed Canonical Viewports + Zoom Badge */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-lg border border-white/12 bg-[#111310] p-0.5 text-xs">
              <button
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-semibold transition ${interactionMode === "comment"
                  ? "bg-[#a3b840] text-[#111310]"
                  : "text-white/65 hover:text-white"
                  }`}
                onClick={() => setInteractionMode("comment")}
                type="button"
              >
                <MapPin size={13} />
                Comment (C)
              </button>
              <button
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-semibold transition ${interactionMode === "browse"
                  ? "bg-[#a3b840] text-[#111310]"
                  : "text-white/65 hover:text-white"
                  }`}
                onClick={() => {
                  setInteractionMode("browse");
                  setPendingClick(null);
                }}
                type="button"
              >
                <MousePointer2 size={13} />
                Browse (B)
              </button>
            </div>

            <div className="flex items-center rounded-lg border border-white/12 bg-[#111310] p-0.5 text-xs">
              <button
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold transition ${viewport === "desktop"
                  ? "bg-white/15 text-white"
                  : "text-white/55 hover:text-white"
                  }`}
                onClick={() => setViewport("desktop")}
                title="Canonical Desktop (1400px)"
                type="button"
              >
                <Monitor size={13} />
                1400
              </button>
              <button
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold transition ${viewport === "tablet"
                  ? "bg-white/15 text-white"
                  : "text-white/55 hover:text-white"
                  }`}
                onClick={() => setViewport("tablet")}
                title="Tablet (768px)"
                type="button"
              >
                <Tablet size={13} />
                768
              </button>
              <button
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold transition ${viewport === "mobile"
                  ? "bg-white/15 text-white"
                  : "text-white/55 hover:text-white"
                  }`}
                onClick={() => setViewport("mobile")}
                title="Mobile (390px)"
                type="button"
              >
                <Smartphone size={13} />
                390
              </button>
            </div>

            <span className="rounded-md border border-dashed border-white/15 px-2 py-1 font-mono text-[11px] text-white/65">
              {targetWidth}×{targetHeight} · {Math.round(scale * 100)}%
            </span>
          </div>

          {/* Right: Pins Toggle + Export PDF + Share */}
          <div className="flex items-center gap-2 text-xs">
            <button
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#111310] px-2.5 py-1.5 font-semibold text-white/80 transition hover:border-white/25"
              onClick={() => setShowPins((v) => !v)}
              type="button"
            >
              {showPins ? <Eye size={13} /> : <EyeOff size={13} />}
              {showPins ? "Pins: ON" : "Pins: OFF"}
            </button>

            {mode === "team" && (
              <>
                <button
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-semibold transition ${rightPanelTab === "walkthrough" || walkthrough?.enabled
                    ? "border-[#a3b840]/60 bg-[#a3b840]/15 text-[#c8db5a]"
                    : "border-white/12 bg-[#111310] text-white/85 hover:border-[#a3b840]/50 hover:text-[#c8db5a]"
                    }`}
                  onClick={() => setRightPanelTab("walkthrough")}
                  type="button"
                >
                  {walkthroughGenerating ? (
                    <Loader2 className="animate-spin" size={13} />
                  ) : (
                    <Compass size={13} />
                  )}
                  Walkthrough
                  {walkthrough?.enabled ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#a3b840]" />
                  ) : null}
                </button>

                <button
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#111310] px-2.5 py-1.5 font-semibold text-white/85 transition hover:border-[#a3b840]/50 hover:text-[#c8db5a] disabled:opacity-50"
                  disabled={exportingPdf}
                  onClick={handleExportPdf}
                  type="button"
                >
                  {exportingPdf ? (
                    <Loader2 className="animate-spin" size={13} />
                  ) : (
                    <Download size={13} />
                  )}
                  Export PDF
                </button>

                <button
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#a3b840] px-3 py-1.5 font-bold text-[#111310] transition hover:bg-[#b5cb4b]"
                  onClick={() => {
                    setSharePathMode(urlPath !== "/" ? "current" : "home");
                    setShareOpen(true);
                  }}
                  type="button"
                >
                  <Share2 size={13} />
                  Share
                </button>
              </>
            )}
            {mode === "client" && (
              <button
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#111310] px-2.5 py-1.5 font-semibold text-white/85 transition hover:border-[#a3b840]/50 hover:text-white"
                onClick={() => {
                  setClientReviewOpen(false);
                  setInteractionMode("browse");
                  setPendingClick(null);
                }}
                title="Exit comment mode and return to full browsing"
                type="button"
              >
                <Maximize2 size={13} />
                Exit Comment Mode
              </button>
            )}
          </div>
        </header>
      )
      }

      {/* Main Split: Scaled Stage (or Full-Width Browse) + Right Drawer */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Scaled Website Stage */}
        <div
          className={
            isFullBrowse
              ? "relative flex flex-1 overflow-hidden bg-white"
              : "relative flex flex-1 flex-col items-center overflow-hidden bg-[#0c0e0b] p-4"
          }
          ref={stageRef}
        >
          {!isFullBrowse && (
            <div className="mb-2 flex w-full items-center justify-between text-[11px] text-white/45">
              <span>
                {interactionMode === "comment"
                  ? "Comment mode: Click anywhere on the site to place a pin."
                  : "Browse mode: Interact and click links normally to navigate pages."}
              </span>
              <span className="font-mono">{urlPath}</span>
            </div>
          )}

          <div
            className={
              isFullBrowse
                ? `relative h-full w-full overflow-hidden bg-white transition-all duration-300 ${!gateUnlocked ? "pointer-events-none select-none scale-[1.01] blur-md" : ""
                }`
                : "relative overflow-hidden rounded-xl border border-white/15 bg-white shadow-2xl shadow-black/60"
            }
            ref={iframeContainerRef}
            style={isFullBrowse ? undefined : { width: scaledWidth, height: scaledHeight }}
          >
            {!iframeLoaded && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#111310] text-xs text-white/60">
                <Loader2 className="animate-spin text-[#a3b840]" size={22} />
                <span>
                  {isFullBrowse
                    ? "Loading website..."
                    : `Loading website at ${targetWidth}×${targetHeight}...`}
                </span>
                {iframeLoadSlow && (
                  <button
                    className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-[#a3b840]/50 bg-[#a3b840]/15 px-3 py-1.5 text-[11px] font-semibold text-[#c8db5a] transition hover:bg-[#a3b840]/25"
                    onClick={() => {
                      setIframeLoadSlow(false);
                      setIframeReloadNonce((n) => n + 1);
                    }}
                    type="button"
                  >
                    <RotateCcw size={12} />
                    Reload Preview
                  </button>
                )}
              </div>
            )}

            <iframe
              className={`origin-top-left border-0 bg-white ${walkthroughActive ? "pointer-events-none select-none" : ""
                }`}
              key={`${siteTarget}-${urlPath}-${iframeReloadNonce}`}
              onLoad={() => setIframeLoaded(true)}
              ref={iframeRef}
              src={proxySrc}
              style={
                isFullBrowse
                  ? { width: "100%", height: "100%" }
                  : {
                    width: targetWidth,
                    height: targetHeight,
                    transform: `scale(${scale})`,
                  }
              }
              title={`Visual Review - ${projectName}`}
            />

            {/* Floating New Pin Composer */}
            {!isFullBrowse && pendingClick && (
              <div
                className="absolute z-30 w-80 rounded-2xl border border-white/15 bg-[#171914] p-3.5 text-[#e8eae0] shadow-2xl shadow-black/70"
                style={{
                  left: Math.max(
                    12,
                    Math.min(scaledWidth - 332, Math.round(pendingClick.clientX * scale) + 12),
                  ),
                  top: Math.max(
                    12,
                    Math.min(scaledHeight - 210, Math.round(pendingClick.clientY * scale) + 12),
                  ),
                }}
              >
                <form className="space-y-2.5" onSubmit={handleSubmitPin}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#c8db5a]">
                      <MapPin size={13} />
                      Pin #{pins.length + 1} ({viewport})
                    </span>
                    <button
                      className="text-white/45 hover:text-white"
                      onClick={() => setPendingClick(null)}
                      type="button"
                    >
                      <X size={14} />
                    </button>
                  </div>

                  <textarea
                    autoFocus
                    className="w-full rounded-xl border border-white/12 bg-[#111310] p-2.5 text-xs text-white placeholder:text-white/30 focus:border-[#a3b840] focus:outline-none"
                    onChange={(e) => setNewCommentText(e.target.value)}
                    placeholder="What should change here?"
                    rows={3}
                    value={newCommentText}
                  />

                  {pendingAttachmentUrl && (
                    <div className="flex items-center justify-between rounded-lg border border-[#a3b840]/30 bg-[#a3b840]/10 px-2.5 py-1 text-[11px] text-[#c8db5a]">
                      <span className="truncate">Image attached</span>
                      <button
                        onClick={() => setPendingAttachmentUrl(null)}
                        type="button"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-0.5">
                    <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-white/60 hover:text-white">
                      {uploadingAttachment ? (
                        <Loader2 className="animate-spin" size={12} />
                      ) : (
                        <Paperclip size={12} />
                      )}
                      Attach image
                      <input
                        accept="image/*"
                        className="hidden"
                        onChange={handleUploadExtraImage}
                        type="file"
                      />
                    </label>

                    <button
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#a3b840] px-3 py-1.5 text-xs font-bold text-[#111310] transition hover:bg-[#b5cb4b] disabled:opacity-50"
                      disabled={submittingPin || !newCommentText.trim()}
                      type="submit"
                    >
                      {submittingPin ? (
                        <Loader2 className="animate-spin" size={12} />
                      ) : (
                        <Send size={12} />
                      )}
                      {submittingPin ? "Saving..." : "Post Pin"}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>

          {needsDesktopCapture && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0c0e0b]/75 p-6 backdrop-blur-sm">
              <div className="w-full max-w-sm space-y-4 rounded-2xl border border-white/12 bg-[#171914] p-6 text-center shadow-2xl shadow-black/70">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#a3b840]/30 bg-[#a3b840]/15 text-[#c8db5a]">
                  <Camera size={22} />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base font-bold text-[#f3f4ec]">Enable Exact Pin Screenshots</h3>
                  <p className="text-xs leading-relaxed text-white/60">
                    Click <strong className="text-white">Allow</strong> once and keep{" "}
                    <strong className="text-white">this tab</strong> selected so every pin captures the
                    exact pixels shown on your screen. Only the website area is captured.
                  </p>
                </div>

                {captureError && (
                  <p className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                    {captureError}
                  </p>
                )}

                <div className="space-y-2 pt-1">
                  <button
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#a3b840] py-2.5 text-xs font-bold text-[#111310] transition hover:bg-[#b5cb4b] disabled:opacity-50"
                    disabled={requestingCapture}
                    onClick={() => void requestTabCapture()}
                    type="button"
                  >
                    {requestingCapture ? (
                      <Loader2 className="animate-spin" size={14} />
                    ) : (
                      <Camera size={14} />
                    )}
                    {requestingCapture ? "Waiting for permission..." : "Enable Screenshot Capture"}
                  </button>
                  <button
                    className="w-full rounded-xl border border-white/12 py-2 text-xs font-semibold text-white/70 transition hover:border-white/25 hover:text-white"
                    onClick={() => setInteractionMode("browse")}
                    type="button"
                  >
                    Switch to Browse Mode
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Sidebar: Tabbed Comments + Walkthrough (Team) / Comments (Client) */}
        {!isFullBrowse && (
          <aside className="flex h-72 w-full flex-col border-t border-white/10 bg-[#171914] lg:h-auto lg:w-96 lg:border-l lg:border-t-0">
            {mode === "team" && (
              <div className="grid grid-cols-2 border-b border-white/10 bg-[#111310] p-1.5 text-xs">
                <button
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 font-bold transition ${rightPanelTab === "comments"
                    ? "bg-[#1e2119] text-[#f3f4ec] ring-1 ring-white/15"
                    : "text-white/55 hover:text-white"
                    }`}
                  onClick={() => setRightPanelTab("comments")}
                  type="button"
                >
                  <MessageSquare className={rightPanelTab === "comments" ? "text-[#a3b840]" : ""} size={14} />
                  Comments ({drawerPins.length})
                </button>
                <button
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 font-bold transition ${rightPanelTab === "walkthrough"
                    ? "bg-[#1e2119] text-[#f3f4ec] ring-1 ring-[#a3b840]/45"
                    : "text-white/55 hover:text-white"
                    }`}
                  onClick={() => setRightPanelTab("walkthrough")}
                  type="button"
                >
                  <Compass className={rightPanelTab === "walkthrough" || walkthrough?.enabled ? "text-[#a3b840]" : ""} size={14} />
                  Walkthrough
                  {walkthrough?.enabled ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#a3b840]" />
                  ) : null}
                </button>
              </div>
            )}

            {mode === "team" && rightPanelTab === "walkthrough" ? (
              <div className="flex-1 space-y-4 overflow-y-auto p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                  <div>
                    <h2 className="text-sm font-bold text-[#f3f4ec]">Guided Walkthrough</h2>
                    <p className="font-mono text-[11px] text-white/45">
                      {siteTarget} · {normalizeCustomPath(urlPath)}
                    </p>
                  </div>
                  {(walkthroughStepsDraft.length > 0 || walkthrough) && (
                    <div className="flex items-center gap-1.5">
                      {walkthroughStepsDraft.length > 0 && (
                        <button
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#a3b840]/50 bg-[#a3b840]/15 px-3 py-1.5 text-xs font-bold text-[#c8db5a] transition hover:bg-[#a3b840]/25"
                          onClick={startWalkthrough}
                          type="button"
                        >
                          <Play size={12} />
                          Preview
                        </button>
                      )}
                      <button
                        className="inline-flex items-center gap-1 rounded-lg border border-red-400/30 bg-red-500/10 px-2.5 py-1.5 text-xs font-semibold text-red-200 transition hover:bg-red-500/20 disabled:opacity-45"
                        disabled={walkthroughSaving || walkthroughGenerating}
                        onClick={() => void handleDeleteWalkthrough()}
                        title="Delete saved walkthrough"
                        type="button"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  )}
                </div>

                {/* Enable Toggle */}
                <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#111310] p-3">
                  <p className="font-semibold text-[#f3f4ec]">Show to clients</p>
                  <button
                    aria-checked={Boolean(walkthrough?.enabled)}
                    aria-label="Toggle client walkthrough"
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition disabled:opacity-50 ${walkthrough?.enabled
                      ? "border-[#a3b840] bg-[#a3b840]"
                      : "border-white/15 bg-white/10"
                      }`}
                    disabled={walkthroughSaving || walkthroughGenerating}
                    onClick={() => void handleToggleWalkthroughEnabled(!walkthrough?.enabled)}
                    role="switch"
                    type="button"
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full transition ${walkthrough?.enabled ? "translate-x-6 bg-[#111310]" : "translate-x-1 bg-white/75"
                        }`}
                    />
                  </button>
                </div>

                {/* Voice + Guidance + Generate + Progress */}
                <div className="space-y-3 rounded-xl border border-white/10 bg-[#111310] p-3">
                  <div>
                    <label className="mb-1 block font-semibold text-white/70" htmlFor="wt-voice">
                      Voice
                    </label>
                    <select
                      className="w-full rounded-xl border border-white/12 bg-[#171914] px-3 py-2 text-xs text-white outline-none focus:border-[#a3b840]"
                      id="wt-voice"
                      onChange={(e) => setWalkthroughVoice(e.target.value)}
                      value={walkthroughVoice}
                    >
                      {WALKTHROUGH_VOICES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-white/70" htmlFor="wt-guidance">
                      Notes (optional)
                    </label>
                    <textarea
                      className="min-h-14 w-full resize-y rounded-xl border border-white/12 bg-[#171914] p-2.5 text-xs leading-5 text-white placeholder:text-white/30 focus:border-[#a3b840] focus:outline-none"
                      id="wt-guidance"
                      onChange={(e) => setWalkthroughGuidance(e.target.value)}
                      placeholder="Optional notes for the AI..."
                      value={walkthroughGuidance}
                    />
                    <div className="mt-2 grid grid-cols-3 gap-1.5">
                      <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/8 bg-[#171914] px-2 py-1.5 text-[11px] font-medium text-white/80">
                        <input
                          checked={walkthroughIncludeHeader}
                          className="h-3.5 w-3.5 accent-[#a3b840]"
                          onChange={(e) => setWalkthroughIncludeHeader(e.target.checked)}
                          type="checkbox"
                        />
                        Header
                      </label>
                      <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/8 bg-[#171914] px-2 py-1.5 text-[11px] font-medium text-white/80">
                        <input
                          checked={walkthroughIncludeVisualDirection}
                          className="h-3.5 w-3.5 accent-[#a3b840]"
                          onChange={(e) => setWalkthroughIncludeVisualDirection(e.target.checked)}
                          type="checkbox"
                        />
                        Visuals
                      </label>
                      <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/8 bg-[#171914] px-2 py-1.5 text-[11px] font-medium text-white/80">
                        <input
                          checked={walkthroughIncludeFooter}
                          className="h-3.5 w-3.5 accent-[#a3b840]"
                          onChange={(e) => setWalkthroughIncludeFooter(e.target.checked)}
                          type="checkbox"
                        />
                        Footer
                      </label>
                    </div>
                  </div>

                  <button
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#a3b840] px-3 py-2.5 text-xs font-bold text-[#111310] transition hover:bg-[#b5cb4b] disabled:opacity-50"
                    disabled={walkthroughGenerating || !iframeLoaded}
                    onClick={() => void handleGenerateWalkthrough(true)}
                    type="button"
                  >
                    {walkthroughGenerating ? (
                      <Loader2 className="animate-spin" size={14} />
                    ) : (
                      <Sparkles size={14} />
                    )}
                    {walkthroughGenerating
                      ? "Generating Walkthrough..."
                      : walkthroughStepsDraft.length > 0
                        ? "Regenerate Walkthrough"
                        : "Generate Walkthrough"}
                  </button>

                  {walkthroughProgress && (
                    <div className="space-y-1.5 rounded-xl border border-[#a3b840]/30 bg-[#171914] p-2.5">
                      <div className="flex items-center justify-between text-[11px] font-semibold">
                        <span className="text-[#c8db5a]">{walkthroughProgress.message}</span>
                        <span className="font-mono text-white/70">{walkthroughProgress.percent}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-[#a3b840] transition-all duration-300"
                          style={{ width: `${Math.max(4, Math.min(100, walkthroughProgress.percent))}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {walkthroughError && (
                    <p className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-200">
                      {walkthroughError}
                    </p>
                  )}
                  {walkthroughNotice && !walkthroughProgress && (
                    <p className="rounded-lg border border-[#a3b840]/25 bg-[#a3b840]/10 px-3 py-2 text-[11px] text-[#c8db5a]">
                      {walkthroughNotice}
                    </p>
                  )}
                </div>

                {/* Generated Stops Editor */}
                {walkthroughStepsDraft.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-white/50">
                        Stops ({walkthroughStepsDraft.length})
                      </h3>
                      <button
                        className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-[#c8db5a] transition hover:border-[#a3b840]/50 disabled:opacity-45"
                        disabled={walkthroughSaving}
                        onClick={() => void handleSaveWalkthroughEdits(true)}
                        type="button"
                      >
                        {walkthroughSaving ? "Updating Voice..." : "Save & Update Voice"}
                      </button>
                    </div>

                    {walkthroughStepsDraft.map((step, idx) => (
                      <div
                        key={step.id || idx}
                        className="space-y-2 rounded-xl border border-white/10 bg-[#111310] p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full bg-[#a3b840]/20 px-2 py-0.5 text-[10px] font-bold text-[#c8db5a]">
                            Stop {idx + 1} · {(step.cues?.length ?? 1)} cues
                          </span>
                          <span className="truncate font-mono text-[10px] text-white/35">
                            {step.selector}
                          </span>
                        </div>
                        <input
                          className="w-full rounded-lg border border-white/10 bg-[#171914] px-2.5 py-1.5 text-xs font-semibold text-white focus:border-[#a3b840] focus:outline-none"
                          onChange={(e) =>
                            setWalkthroughStepsDraft((curr) =>
                              curr.map((s, i) => (i === idx ? { ...s, title: e.target.value } : s)),
                            )
                          }
                          placeholder="Stop title"
                          value={step.title}
                        />
                        <textarea
                          className="min-h-20 w-full resize-y rounded-lg border border-white/10 bg-[#171914] p-2 text-xs leading-5 text-white/85 focus:border-[#a3b840] focus:outline-none"
                          onChange={(e) =>
                            setWalkthroughStepsDraft((curr) =>
                              curr.map((s, i) => (i === idx ? { ...s, script: e.target.value } : s)),
                            )
                          }
                          value={step.script}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="space-y-2.5 border-b border-white/10 p-3.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <MessageSquare className="text-[#a3b840]" size={15} />
                      <h2 className="text-sm font-bold text-[#f3f4ec]">
                        Comments ({drawerPins.length})
                      </h2>
                    </div>

                    <div className="flex items-center rounded-md border border-white/10 bg-[#111310] p-0.5 text-[11px]">
                      <button
                        className={`rounded px-2 py-0.5 font-medium ${scopeFilter === "page" ? "bg-white/15 text-white" : "text-white/50"
                          }`}
                        onClick={() => setScopeFilter("page")}
                        type="button"
                      >
                        This page
                      </button>
                      <button
                        className={`rounded px-2 py-0.5 font-medium ${scopeFilter === "all" ? "bg-white/15 text-white" : "text-white/50"
                          }`}
                        onClick={() => setScopeFilter("all")}
                        type="button"
                      >
                        All pages
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 text-xs">
                    {(["open", "resolved", "all"] as const).map((status) => (
                      <button
                        className={`rounded-md px-2.5 py-1 font-semibold capitalize transition ${statusFilter === status
                          ? "border border-white/15 bg-[#111310] text-white"
                          : "text-white/50 hover:text-white/80"
                          }`}
                        key={status}
                        onClick={() => setStatusFilter(status)}
                        type="button"
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
                  {loadingPins ? (
                    <div className="flex items-center justify-center py-10 text-xs text-white/45">
                      <Loader2 className="mr-2 animate-spin" size={14} />
                      Loading pins...
                    </div>
                  ) : drawerPins.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-white/45">
                      No {statusFilter === "all" ? "" : statusFilter} comments yet. Switch to{" "}
                      <strong className="text-white/75">Comment (C)</strong> mode and click anywhere on
                      the page to leave a pin.
                    </div>
                  ) : (
                    drawerPins.map((pin) => {
                      const isActive = activePinId === pin.id;
                      const pinViewport = (pin.metadata?.viewport as string | undefined) || "desktop";
                      const screenshotUrl =
                        typeof pin.metadata?.pinScreenshotUrl === "string"
                          ? pin.metadata.pinScreenshotUrl
                          : null;

                      return (
                        <div
                          className={`cursor-pointer space-y-2.5 rounded-xl border p-3 text-xs transition ${isActive
                            ? "border-[#a3b840] bg-[#1e2119]"
                            : "border-white/10 bg-[#111310] hover:border-white/25"
                            }`}
                          key={pin.id}
                          onClick={() => handleFocusPin(pin)}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-extrabold ${pin.status === "resolved"
                                  ? "border border-white/20 bg-white/10 text-white/60"
                                  : "bg-[#a3b840] text-[#111310]"
                                  }`}
                              >
                                {pin.number}
                              </span>
                              <span className="font-semibold text-[#f3f4ec]">{pin.author}</span>
                            </div>
                            <span className="text-[11px] text-white/40">
                              {formatRelativeTime(pin.createdAt)}
                            </span>
                          </div>

                          <p className="leading-relaxed text-white/90">{pin.commentText}</p>

                          {(screenshotUrl || pin.imageUrls.length > 0) && (
                            <div className="flex flex-wrap gap-1.5">
                              {screenshotUrl && (
                                <button
                                  className="overflow-hidden rounded-lg border border-white/12 transition hover:border-[#a3b840]"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setLightboxUrl(screenshotUrl);
                                  }}
                                  title="View captured pin snapshot"
                                  type="button"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    alt={`Pin #${pin.number} snapshot`}
                                    className="h-16 w-28 object-cover"
                                    src={screenshotUrl}
                                  />
                                </button>
                              )}
                              {pin.imageUrls.map((u) => (
                                <button
                                  className="overflow-hidden rounded-lg border border-white/12 transition hover:border-[#a3b840]"
                                  key={u}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setLightboxUrl(u);
                                  }}
                                  type="button"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img alt="Attachment" className="h-16 w-16 object-cover" src={u} />
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Replies */}
                          {(pin.comments?.length ?? 0) > 0 && (
                            <div className="space-y-1.5 border-l-2 border-white/10 pl-2.5">
                              {pin.comments!.map((c) => (
                                <div className="space-y-0.5" key={c.id}>
                                  <div className="flex items-center justify-between text-[11px]">
                                    <span className="font-semibold text-[#c8db5a]">
                                      {c.authorName ||
                                        (c.authorType === "agency" ? "Supercraft Team" : "Client")}
                                    </span>
                                    <span className="text-white/35">
                                      {formatRelativeTime(c.createdAt)}
                                    </span>
                                  </div>
                                  <p className="text-white/75">{c.body}</p>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Inline Reply Box */}
                          <div
                            className="flex gap-1.5 pt-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              className="flex-1 rounded-lg border border-white/10 bg-[#171914] px-2.5 py-1 text-[11px] text-white placeholder:text-white/30 focus:border-[#a3b840] focus:outline-none"
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({ ...prev, [pin.id]: e.target.value }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  void handleSendReply(pin.id);
                                }
                              }}
                              placeholder="Reply..."
                              type="text"
                              value={replyDrafts[pin.id] || ""}
                            />
                            <button
                              className="rounded-lg border border-white/12 px-2 py-1 text-[11px] font-semibold text-white/80 hover:border-[#a3b840] hover:text-[#c8db5a] disabled:opacity-40"
                              disabled={sendingReplyId === pin.id || !(replyDrafts[pin.id] || "").trim()}
                              onClick={() => handleSendReply(pin.id)}
                              type="button"
                            >
                              Send
                            </button>
                          </div>

                          <div
                            className="flex items-center justify-between border-t border-white/8 pt-2 text-[11px]"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span className="font-mono text-white/40">
                              {pin.urlPath || "/"} · {pinViewport}
                            </span>
                            <div className="flex items-center gap-2.5">
                              <button
                                className="inline-flex items-center gap-1 font-semibold text-[#c8db5a] hover:underline"
                                onClick={() => handleToggleStatus(pin)}
                                type="button"
                              >
                                {pin.status === "resolved" ? (
                                  <>
                                    <RotateCcw size={11} />
                                    Reopen
                                  </>
                                ) : (
                                  <>
                                    <CheckCircle2 size={11} />
                                    Resolve
                                  </>
                                )}
                              </button>
                              {mode === "team" && (
                                <button
                                  aria-label="Delete pin"
                                  className="text-red-300/60 hover:text-red-200"
                                  onClick={() => handleDeletePin(pin.id)}
                                  type="button"
                                >
                                  <Trash2 size={12} />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </aside>
        )}
      </div>

      {/* Floating Right-Edge Tabs for Client Full-Width Browse Mode */}
      {
        mode === "client" && gateUnlocked && !clientReviewOpen && !walkthroughActive && !walkthroughPromptOpen && (
          <div className="fixed right-0 top-1/2 z-40 flex -translate-y-1/2 flex-col items-end gap-2">
            {walkthrough?.enabled && walkthrough.steps.length > 0 && (
              <button
                className="flex flex-col items-center gap-1 rounded-l-2xl border border-r-0 border-white/15 bg-[#171914]/95 px-2.5 py-3 text-[#e8eae0] shadow-xl shadow-black/50 backdrop-blur-md transition hover:border-[#a3b840] hover:bg-[#1e211a]"
                onClick={startWalkthrough}
                title="Start Guided Walkthrough"
                type="button"
              >
                <Compass className="text-[#a3b840]" size={17} />
                <span className="text-[10px] font-bold tracking-wide text-[#c8db5a] [writing-mode:vertical-rl]">
                  Tour
                </span>
              </button>
            )}
            <button
              className="flex flex-col items-center gap-1.5 rounded-l-2xl border border-r-0 border-[#a3b840]/50 bg-[#171914]/95 px-2.5 py-3.5 text-[#e8eae0] shadow-2xl shadow-black/60 backdrop-blur-md transition hover:border-[#a3b840] hover:bg-[#1e211a]"
              onClick={() => {
                setClientReviewOpen(true);
                setInteractionMode("comment");
                if (captureSupported && !captureReady) {
                  void requestTabCapture();
                }
              }}
              title="Open Comment Mode"
              type="button"
            >
              <MessageSquare className="text-[#a3b840]" size={18} />
              <span className="text-[11px] font-bold tracking-wide text-[#f3f4ec] [writing-mode:vertical-rl]">
                Comment
              </span>
              {openPinCount > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#a3b840] px-1 text-[10px] font-extrabold text-[#111310]">
                  {openPinCount}
                </span>
              )}
            </button>
          </div>
        )
      }

      {/* Hidden audio element for walkthrough voice playback */}
      <audio
        className="hidden"
        onEnded={() => {
          if (!walkthroughActive) return;
          if (walkthroughStepIdx < activeWalkthroughSteps.length - 1) {
            walkthroughAdvanceTimerRef.current = window.setTimeout(() => {
              setWalkthroughStepIdx((idx) => idx + 1);
            }, 550);
          } else {
            exitWalkthrough(true);
          }
        }}
        onLoadedMetadata={(e) => {
          const dur = e.currentTarget.duration;
          if (Number.isFinite(dur) && dur > 0) {
            setWalkthroughAudioDuration(dur);
          }
        }}
        onTimeUpdate={(e) => {
          setWalkthroughAudioTime(e.currentTarget.currentTime || 0);
        }}
        ref={walkthroughAudioRef}
      />

      {/* Client Guided Walkthrough Prompt Modal */}
      {
        mode === "client" && gateUnlocked && walkthroughPromptOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-6 backdrop-blur-sm">
            <div className="w-full max-w-md space-y-5 rounded-3xl border border-[#a3b840]/35 bg-[#171914]/95 p-7 shadow-2xl shadow-black/70 backdrop-blur-md">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#a3b840]/30 bg-[#a3b840]/15 text-[#c8db5a]">
                <Compass size={24} />
              </div>
              <div className="space-y-1.5 text-center">
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#a3b840]">
                  Recorded Walkthrough
                </p>
                <h2 className="text-xl font-bold text-[#f3f4ec]">
                  We&apos;ve recorded a quick walkthrough for you
                </h2>
                <p className="text-xs leading-5 text-white/60">
                  We recorded a short walkthrough to explain our thought process, design decisions, and customer journey behind this draft (~1 min). You can explore and leave comments right after.
                </p>
              </div>
              <div className="space-y-2.5 pt-1">
                <button
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#a3b840] py-3 text-sm font-bold text-[#111310] transition hover:bg-[#b5cb4b]"
                  onClick={startWalkthrough}
                  type="button"
                >
                  <Play size={15} />
                  Watch Recorded Walkthrough ({activeWalkthroughSteps.length} stops)
                </button>
                <button
                  className="w-full rounded-xl border border-white/12 py-2.5 text-xs font-semibold text-white/70 transition hover:border-white/25 hover:text-white"
                  onClick={() => setWalkthroughPromptOpen(false)}
                  type="button"
                >
                  No thanks, explore on my own
                </button>
              </div>
            </div>
          </div>
        )
      }

      {/* Movie-Style Full-Sentence Subtitles + Minimal Corner Controls during Walkthrough */}
      {
        walkthroughActive && currentWalkthroughStep && (
          <>
            {movieSubtitle && (
              <div className="pointer-events-none fixed inset-x-0 bottom-7 z-50 flex justify-center px-6">
                <div className="max-w-2xl rounded-xl border border-white/10 bg-black/80 px-5 py-2.5 text-center shadow-2xl shadow-black/75 backdrop-blur-sm">
                  <p
                    className="text-sm font-semibold leading-snug text-white sm:text-lg"
                    style={{ textShadow: "0 1px 3px rgba(0, 0, 0, 0.9)" }}
                  >
                    {movieSubtitle}
                  </p>
                </div>
              </div>
            )}

            {/* Minimal Floating Control Pill */}
            <div className="fixed bottom-4 right-4 z-50 flex items-center gap-1 rounded-full border border-white/15 bg-[#171914]/85 px-2.5 py-1.5 text-[11px] text-[#e8eae0] shadow-2xl shadow-black/70 backdrop-blur-md">
              <span className="px-1.5 font-mono font-bold text-[#c8db5a]">
                {walkthroughStepIdx + 1}/{activeWalkthroughSteps.length}
              </span>
              <button
                aria-label="Previous stop"
                className="rounded-full p-1 text-white/75 transition hover:bg-white/10 hover:text-white disabled:opacity-30"
                disabled={walkthroughStepIdx === 0}
                onClick={() => {
                  setWalkthroughPlaying(true);
                  setWalkthroughStepIdx((i) => Math.max(0, i - 1));
                }}
                type="button"
              >
                <SkipBack size={13} />
              </button>
              <button
                aria-label={walkthroughPlaying ? "Pause narration" : "Play narration"}
                className="rounded-full bg-[#a3b840] p-1.5 text-[#111310] transition hover:bg-[#b5cb4b]"
                onClick={toggleWalkthroughPlayPause}
                type="button"
              >
                {walkthroughPlaying ? <Pause size={12} /> : <Play size={12} />}
              </button>
              <button
                aria-label="Next stop"
                className="rounded-full p-1 text-white/75 transition hover:bg-white/10 hover:text-white"
                onClick={() => {
                  if (walkthroughStepIdx < activeWalkthroughSteps.length - 1) {
                    setWalkthroughPlaying(true);
                    setWalkthroughStepIdx((i) => i + 1);
                  } else {
                    exitWalkthrough(true);
                  }
                }}
                type="button"
              >
                <SkipForward size={13} />
              </button>
              <button
                className="rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white/75 transition hover:bg-white/10 hover:text-white"
                onClick={() => setWalkthroughSpeed((s) => (s === 1 ? 1.25 : 1))}
                type="button"
              >
                {walkthroughSpeed}x
              </button>
              <button
                aria-label={walkthroughMuted ? "Unmute narration" : "Mute narration"}
                className="rounded-full p-1 text-white/75 transition hover:bg-white/10 hover:text-white"
                onClick={() => setWalkthroughMuted((m) => !m)}
                type="button"
              >
                {walkthroughMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
              </button>
              <button
                aria-label="Exit walkthrough"
                className="ml-0.5 inline-flex items-center gap-1 rounded-full border border-white/15 px-2 py-0.5 text-[10px] font-semibold text-white/80 transition hover:border-white/30 hover:text-white"
                onClick={() => exitWalkthrough(false)}
                type="button"
              >
                <X size={11} />
                Exit
              </button>
            </div>
          </>
        )
      }

      {/* Post-Walkthrough Completion Modal (Client chooses to explore or comment) */}
      {
        mode === "client" && walkthroughCompletedOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-6 backdrop-blur-sm">
            <div className="w-full max-w-md space-y-5 rounded-3xl border border-[#a3b840]/35 bg-[#171914]/95 p-7 shadow-2xl shadow-black/70 backdrop-blur-md">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#a3b840]/30 bg-[#a3b840]/15 text-[#c8db5a]">
                <CheckCircle2 size={24} />
              </div>
              <div className="space-y-1.5 text-center">
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#a3b840]">
                  Tour Complete
                </p>
                <h2 className="text-xl font-bold text-[#f3f4ec]">
                  Ready to explore or leave comments?
                </h2>
                <p className="text-xs leading-5 text-white/60">
                  Scrolling is now unlocked. You can freely browse the page or switch into Comment Mode to pin feedback anywhere.
                </p>
              </div>
              <div className="space-y-2.5 pt-1">
                <button
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#a3b840] py-3 text-sm font-bold text-[#111310] transition hover:bg-[#b5cb4b]"
                  onClick={() => {
                    setWalkthroughCompletedOpen(false);
                    setClientReviewOpen(true);
                    setInteractionMode("comment");
                    if (captureSupported && !captureReady) {
                      void requestTabCapture();
                    }
                  }}
                  type="button"
                >
                  <MessageSquare size={15} />
                  Leave Comments
                </button>
                <button
                  className="w-full rounded-xl border border-white/12 py-2.5 text-xs font-semibold text-white/70 transition hover:border-white/25 hover:text-white"
                  onClick={() => setWalkthroughCompletedOpen(false)}
                  type="button"
                >
                  Browse Page Freely
                </button>
                <button
                  className="w-full text-[11px] font-semibold text-[#c8db5a] hover:underline"
                  onClick={startWalkthrough}
                  type="button"
                >
                  Replay Walkthrough
                </button>
              </div>
            </div>
          </div>
        )
      }

      {/* Passcode Overlay Gate (Client Mode) */}
      {
        !gateUnlocked && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-6 backdrop-blur-sm">
            <form
              className="w-full max-w-sm space-y-5 rounded-3xl border border-white/12 bg-[#171914]/95 p-7 shadow-2xl shadow-black/60 backdrop-blur-md"
              onSubmit={handleVerifyGate}
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#a3b840]/30 bg-[#a3b840]/15 text-[#c8db5a]">
                <Lock size={22} />
              </div>
              <div className="space-y-1 text-center">
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#a3b840]">
                  Visual Review
                </p>
                <h1 className="text-xl font-bold text-[#f3f4ec]">{projectName}</h1>
                <p className="text-xs text-white/55">
                  Enter your name and the 4-digit review passcode to unlock and comment.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-white/60">Your Name</label>
                  <input
                    autoFocus
                    className="w-full rounded-xl border border-white/12 bg-[#111310] px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:border-[#a3b840] focus:outline-none"
                    onChange={(e) => setReviewerName(e.target.value)}
                    placeholder="e.g. Sarah"
                    required
                    type="text"
                    value={reviewerName}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-white/60">
                    4-Digit Passcode
                  </label>
                  <input
                    className="w-full rounded-xl border border-white/12 bg-[#111310] px-3.5 py-2.5 text-center font-mono text-lg font-bold tracking-[0.45em] text-white placeholder:text-white/20 focus:border-[#a3b840] focus:outline-none"
                    inputMode="numeric"
                    maxLength={6}
                    onChange={(e) => setPasscodeInput(e.target.value)}
                    placeholder="••••"
                    required
                    type="password"
                    value={passcodeInput}
                  />
                </div>
              </div>

              {gateError && (
                <p className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                  {gateError}
                </p>
              )}

              <button
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#a3b840] py-3 text-sm font-bold text-[#111310] transition hover:bg-[#b5cb4b] disabled:opacity-50"
                disabled={verifyingGate}
                type="submit"
              >
                {verifyingGate ? <Loader2 className="animate-spin" size={16} /> : null}
                Unlock Website
              </button>
            </form>
          </div>
        )
      }

      {/* Share Link Modal */}
      {
        shareOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
            onClick={() => setShareOpen(false)}
          >
            <div
              className="w-full max-w-md space-y-4 rounded-2xl border border-white/12 bg-[#171914] p-5 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#f3f4ec]">Share Visual Review Link</h3>
                <button
                  className="text-white/50 hover:text-white"
                  onClick={() => setShareOpen(false)}
                  type="button"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="mb-1.5 block text-white/55">Page to Open</label>
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-[#111310] p-1">
                    <button
                      className={`rounded-lg px-2.5 py-1.5 font-semibold transition ${sharePathMode === "home"
                        ? "bg-[#a3b840] text-[#111310]"
                        : "text-white/65 hover:text-white"
                        }`}
                      onClick={() => setSharePathMode("home")}
                      type="button"
                    >
                      Home (/)
                    </button>
                    <button
                      className={`truncate rounded-lg px-2.5 py-1.5 font-semibold transition disabled:opacity-40 ${sharePathMode === "current"
                        ? "bg-[#a3b840] text-[#111310]"
                        : "text-white/65 hover:text-white"
                        }`}
                      disabled={urlPath === "/"}
                      onClick={() => setSharePathMode("current")}
                      title={urlPath}
                      type="button"
                    >
                      Current ({urlPath})
                    </button>
                  </div>
                </div>

                {hasLive && (
                  <div>
                    <label className="mb-1 block text-white/55">Live Site Review URL</label>
                    <div className="flex gap-2">
                      <input
                        className="flex-1 rounded-xl border border-white/12 bg-[#111310] px-3 py-2 font-mono text-xs text-white"
                        readOnly
                        value={liveShareUrl}
                      />
                      <button
                        className="inline-flex items-center gap-1 rounded-xl bg-[#a3b840] px-3 py-2 font-bold text-[#111310]"
                        onClick={() => {
                          void navigator.clipboard.writeText(liveShareUrl);
                          setShareCopiedKey("live");
                          setTimeout(() => setShareCopiedKey(null), 1500);
                        }}
                        type="button"
                      >
                        {shareCopiedKey === "live" ? <Check size={13} /> : <Copy size={13} />}
                        {shareCopiedKey === "live" ? "Copied" : "Copy"}
                      </button>
                    </div>
                  </div>
                )}

                {hasStaging && (
                  <div>
                    <label className="mb-1 block text-white/55">Staging Site Review URL</label>
                    <div className="flex gap-2">
                      <input
                        className="flex-1 rounded-xl border border-white/12 bg-[#111310] px-3 py-2 font-mono text-xs text-white"
                        readOnly
                        value={stagingShareUrl}
                      />
                      <button
                        className="inline-flex items-center gap-1 rounded-xl bg-[#a3b840] px-3 py-2 font-bold text-[#111310]"
                        onClick={() => {
                          void navigator.clipboard.writeText(stagingShareUrl);
                          setShareCopiedKey("staging");
                          setTimeout(() => setShareCopiedKey(null), 1500);
                        }}
                        type="button"
                      >
                        {shareCopiedKey === "staging" ? <Check size={13} /> : <Copy size={13} />}
                        {shareCopiedKey === "staging" ? "Copied" : "Copy"}
                      </button>
                    </div>
                  </div>
                )}

                {!hasLive && !hasStaging && (
                  <div>
                    <label className="mb-1 block text-white/55">Client Review URL</label>
                    <div className="flex gap-2">
                      <input
                        className="flex-1 rounded-xl border border-white/12 bg-[#111310] px-3 py-2 font-mono text-xs text-white"
                        readOnly
                        value={defaultShareUrl}
                      />
                      <button
                        className="inline-flex items-center gap-1 rounded-xl bg-[#a3b840] px-3 py-2 font-bold text-[#111310]"
                        onClick={() => {
                          void navigator.clipboard.writeText(defaultShareUrl);
                          setShareCopiedKey("default");
                          setTimeout(() => setShareCopiedKey(null), 1500);
                        }}
                        type="button"
                      >
                        {shareCopiedKey === "default" ? <Check size={13} /> : <Copy size={13} />}
                        {shareCopiedKey === "default" ? "Copied" : "Copy"}
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-2 rounded-xl border border-dashed border-white/15 bg-[#111310] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[#f3f4ec]">Client Passcode</div>
                      <div className="text-white/50">Required before client can view or pin</div>
                    </div>
                    {passcodeSaved && (
                      <span className="rounded-md bg-[#a3b840]/20 px-2 py-0.5 text-[11px] font-semibold text-[#c8db5a]">
                        Saved!
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      aria-label="Client passcode"
                      className="w-28 rounded-lg border border-white/15 bg-[#171914] px-3 py-1.5 text-center font-mono text-sm font-bold tracking-widest text-[#c8db5a] focus:border-[#a3b840] focus:outline-none"
                      inputMode="numeric"
                      maxLength={6}
                      onChange={(e) => setPasscodeDraft(e.target.value)}
                      placeholder="1234"
                      type="text"
                      value={passcodeDraft}
                    />
                    {passcodeDraft.trim() !== activePasscode && (
                      <button
                        className="inline-flex items-center gap-1 rounded-lg bg-[#a3b840] px-3 py-1.5 text-xs font-bold text-[#111310] transition hover:bg-[#b5cb4b] disabled:opacity-45"
                        disabled={savingPasscode || passcodeDraft.trim().length < 4}
                        onClick={() => void handleSavePasscode()}
                        type="button"
                      >
                        {savingPasscode ? <Loader2 className="animate-spin" size={12} /> : null}
                        Save
                      </button>
                    )}
                    <button
                      className="ml-auto inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#171914] px-3 py-1.5 text-xs font-semibold text-white/80 transition hover:border-[#a3b840]/50 hover:text-white"
                      onClick={() => {
                        void navigator.clipboard.writeText(activePasscode || "1234");
                        setPasscodeCopied(true);
                        setTimeout(() => setPasscodeCopied(false), 1500);
                      }}
                      title="Copy passcode"
                      type="button"
                    >
                      {passcodeCopied ? <Check size={12} /> : <Copy size={12} />}
                      {passcodeCopied ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )
      }

      {/* Screenshot Lightbox */}
      {
        lightboxUrl && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
            onClick={() => setLightboxUrl(null)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              alt="Pin snapshot preview"
              className="max-h-full max-w-full rounded-xl border border-white/15 shadow-2xl"
              src={lightboxUrl}
            />
          </div>
        )
      }
    </div >
  );
}
