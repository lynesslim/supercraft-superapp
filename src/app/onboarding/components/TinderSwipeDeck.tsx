"use client";

import { Heart, Loader2, RotateCcw, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { WebsiteReferenceItem } from "../types";

interface TinderSwipeDeckProps {
  cards: WebsiteReferenceItem[];
  likedIds: string[];
  passedIds: string[];
  onChange: (likedIds: string[], passedIds: string[]) => void;
  onComplete?: () => void;
  loading?: boolean;
  hasMore?: boolean;
  loadingMore?: boolean;
}

function WebsiteMockupPreview({ item }: { item: WebsiteReferenceItem }) {
  const { preview, imageUrl, thumbnailUrl, title } = item;
  const [activeSrc, setActiveSrc] = useState<string | null>(imageUrl || thumbnailUrl || null);

  useEffect(() => {
    setActiveSrc(imageUrl || thumbnailUrl || null);
  }, [imageUrl, item.id, thumbnailUrl]);

  if (activeSrc) {
    return (
      <div className="relative h-full w-full overflow-hidden bg-black/40">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          alt={title}
          className="h-full w-full object-cover object-top select-none pointer-events-none"
          draggable={false}
          onError={() => {
            if (activeSrc === imageUrl && thumbnailUrl && thumbnailUrl !== imageUrl) {
              setActiveSrc(thumbnailUrl);
            } else {
              setActiveSrc(null);
            }
          }}
          referrerPolicy="no-referrer"
          src={activeSrc}
        />
      </div>
    );
  }

  return (
    <div
      className="relative flex h-full w-full flex-col justify-between overflow-hidden p-5 select-none"
      style={{ backgroundColor: preview.bg, color: preview.text }}
    >
      {/* Top browser bar */}
      <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: `${preview.muted}28` }}>
        <div className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full opacity-50" style={{ backgroundColor: preview.muted }} />
          <span className="h-2 w-2 rounded-full opacity-50" style={{ backgroundColor: preview.muted }} />
          <span className="h-2 w-2 rounded-full opacity-50" style={{ backgroundColor: preview.muted }} />
        </div>
        <div className="flex items-center gap-3 text-[10px] font-medium" style={{ color: preview.muted }}>
          <span>Work</span>
          <span>About</span>
          <span
            className="rounded-full px-2 py-0.5 text-[9px] font-semibold"
            style={{ backgroundColor: preview.accent, color: preview.bg }}
          >
            {preview.cta}
          </span>
        </div>
      </div>

      {/* Layout-specific miniature hero */}
      {preview.layout === "split-hero" && (
        <div className="my-auto grid grid-cols-[1.2fr_1fr] items-center gap-4 py-3">
          <div>
            <span
              className="inline-block rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider"
              style={{ backgroundColor: `${preview.accent}22`, color: preview.accent }}
            >
              Featured
            </span>
            <h4 className="mt-2 text-lg font-bold leading-tight tracking-tight">{preview.headline}</h4>
            <div className="mt-3 flex gap-2">
              <span
                className="rounded-md px-3 py-1.5 text-[10px] font-semibold"
                style={{ backgroundColor: preview.accent, color: preview.bg }}
              >
                {preview.cta}
              </span>
            </div>
          </div>
          <div
            className="h-32 rounded-xl border p-2.5 flex flex-col justify-end"
            style={{ backgroundColor: preview.surface, borderColor: `${preview.muted}25` }}
          >
            <div className="h-2 w-3/4 rounded-full opacity-35" style={{ backgroundColor: preview.text }} />
            <div className="mt-1.5 h-2 w-1/2 rounded-full opacity-20" style={{ backgroundColor: preview.text }} />
          </div>
        </div>
      )}

      {preview.layout === "grid-shop" && (
        <div className="my-auto py-2">
          <p className="text-center text-sm font-bold tracking-tight">{preview.headline}</p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="rounded-lg p-2"
                style={{ backgroundColor: preview.surface }}
              >
                <div
                  className="h-14 rounded-md"
                  style={{ backgroundColor: idx === 1 ? `${preview.accent}33` : `${preview.muted}22` }}
                />
                <div className="mt-2 h-1.5 w-3/4 rounded-full opacity-40" style={{ backgroundColor: preview.text }} />
                <div className="mt-1 h-1.5 w-1/2 rounded-full" style={{ backgroundColor: preview.accent }} />
              </div>
            ))}
          </div>
        </div>
      )}

      {preview.layout === "bento" && (
        <div className="my-auto py-2">
          <h4 className="text-base font-bold leading-snug">{preview.headline}</h4>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <div
              className="col-span-2 h-20 rounded-xl p-2.5 flex flex-col justify-between"
              style={{ backgroundColor: preview.surface }}
            >
              <span className="h-2 w-10 rounded-full" style={{ backgroundColor: preview.accent }} />
              <span className="h-2 w-24 rounded-full opacity-30" style={{ backgroundColor: preview.text }} />
            </div>
            <div
              className="h-20 rounded-xl p-2.5 flex items-end"
              style={{ backgroundColor: preview.accent, color: preview.bg }}
            >
              <span className="text-[10px] font-bold">99.9%</span>
            </div>
          </div>
        </div>
      )}

      {(preview.layout === "editorial" || preview.layout === "bold-dark" || preview.layout === "minimal-card") && (
        <div className="my-auto flex flex-col items-start justify-center py-3">
          <div className="mb-2 flex items-center gap-1.5">
            <span className="h-1.5 w-6 rounded-full" style={{ backgroundColor: preview.accent }} />
            <span className="text-[9px] uppercase tracking-[0.2em]" style={{ color: preview.muted }}>
              01 / Studio
            </span>
          </div>
          <h4 className="max-w-[90%] text-xl font-bold leading-tight tracking-tight">
            {preview.headline}
          </h4>
          <div className="mt-4 flex w-full items-center justify-between rounded-xl p-3" style={{ backgroundColor: preview.surface }}>
            <div className="space-y-1.5">
              <div className="h-2 w-28 rounded-full opacity-40" style={{ backgroundColor: preview.text }} />
              <div className="h-1.5 w-20 rounded-full opacity-20" style={{ backgroundColor: preview.text }} />
            </div>
            <span
              className="rounded-lg px-2.5 py-1 text-[10px] font-semibold"
              style={{ backgroundColor: preview.accent, color: preview.bg }}
            >
              {preview.cta}
            </span>
          </div>
        </div>
      )}

      {/* Bottom placeholder badge */}
      <div className="flex items-center justify-between pt-2 text-[10px]" style={{ color: preview.muted }}>
        <span>Interactive Style Preview</span>
        <div className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full border border-white/20" style={{ backgroundColor: preview.bg }} />
          <span className="h-2.5 w-2.5 rounded-full border border-white/20" style={{ backgroundColor: preview.surface }} />
          <span className="h-2.5 w-2.5 rounded-full border border-white/20" style={{ backgroundColor: preview.accent }} />
        </div>
      </div>
    </div>
  );
}

export default function TinderSwipeDeck({
  cards,
  likedIds,
  passedIds,
  onChange,
  onComplete,
  loading = false,
  hasMore = false,
  loadingMore = false,
}: TinderSwipeDeckProps) {
  const decidedIds = useMemo(() => new Set([...likedIds, ...passedIds]), [likedIds, passedIds]);
  const remainingCards = useMemo(
    () => cards.filter((c) => !decidedIds.has(c.id)),
    [cards, decidedIds],
  );

  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [exitDirection, setExitDirection] = useState<"left" | "right" | null>(null);
  const [history, setHistory] = useState<{ id: string; action: "like" | "pass" }[]>([]);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);

  const activeCard = remainingCards[0] ?? null;
  const nextCard = remainingCards[1] ?? null;

  const commitDecision = useCallback(
    (direction: "left" | "right") => {
      if (!activeCard || exitDirection) return;
      setExitDirection(direction);

      setTimeout(() => {
        const nextLiked =
          direction === "right" ? [...likedIds, activeCard.id] : likedIds;
        const nextPassed =
          direction === "left" ? [...passedIds, activeCard.id] : passedIds;

        setHistory((prev) => [...prev, { id: activeCard.id, action: direction === "right" ? "like" : "pass" }]);
        onChange(nextLiked, nextPassed);
        setExitDirection(null);
        setDragOffset({ x: 0, y: 0 });

        if (remainingCards.length === 1 && !hasMore && !loadingMore && onComplete) {
          setTimeout(onComplete, 250);
        }
      }, 240);
    },
    [
      activeCard,
      exitDirection,
      hasMore,
      likedIds,
      loadingMore,
      onChange,
      onComplete,
      passedIds,
      remainingCards.length,
    ],
  );

  const handleUndo = () => {
    if (history.length === 0 || exitDirection) return;
    const last = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    if (last.action === "like") {
      onChange(
        likedIds.filter((id) => id !== last.id),
        passedIds,
      );
    } else {
      onChange(
        likedIds,
        passedIds.filter((id) => id !== last.id),
      );
    }
  };

  const handleResetDeck = () => {
    setHistory([]);
    onChange([], []);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!activeCard) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        commitDecision("right");
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        commitDecision("left");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeCard, commitDecision]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeCard || exitDirection) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    startPosRef.current = { x: e.clientX, y: e.clientY };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !startPosRef.current) return;
    setDragOffset({
      x: e.clientX - startPosRef.current.x,
      y: (e.clientY - startPosRef.current.y) * 0.35,
    });
  };

  const handlePointerUp = () => {
    if (!isDragging) return;
    setIsDragging(false);
    startPosRef.current = null;

    if (dragOffset.x > 95) {
      commitDecision("right");
    } else if (dragOffset.x < -95) {
      commitDecision("left");
    } else {
      setDragOffset({ x: 0, y: 0 });
    }
  };

  const likeOpacity = Math.min(Math.max(dragOffset.x / 95, 0), 1);
  const passOpacity = Math.min(Math.max(-dragOffset.x / 95, 0), 1);

  if (loading && cards.length === 0) {
    return (
      <div className="flex flex-col items-center">
        <div className="flex h-[380px] w-full max-w-[540px] flex-col items-center justify-center gap-3 rounded-2xl border border-white/10 bg-[#171a14] p-6 text-center sm:h-[430px]">
          <Loader2 className="animate-spin text-[#a3b840]" size={26} />
          <p className="text-sm font-medium text-[#f3f4ec]">Curating website inspiration...</p>
          <p className="text-xs text-white/50">Pulling fresh designs matched to your industry</p>
        </div>
      </div>
    );
  }

  if (!activeCard && (hasMore || loadingMore)) {
    return (
      <div className="flex flex-col items-center">
        <div className="flex h-[380px] w-full max-w-[540px] flex-col items-center justify-center gap-3 rounded-2xl border border-white/10 bg-[#171a14] p-6 text-center sm:h-[430px]">
          <Loader2 className="animate-spin text-[#a3b840]" size={24} />
          <p className="text-sm font-medium text-[#f3f4ec]">Loading more styles...</p>
        </div>
      </div>
    );
  }

  if (!activeCard) {
    const likedItems = cards.filter((c) => likedIds.includes(c.id));
    return (
      <div className="motion-pop rounded-2xl border border-white/10 bg-[#171a14] p-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#a3b840]/20 text-[#a3b840]">
          <Sparkles size={22} />
        </div>
        <h3 className="mt-3 text-lg font-semibold text-[#f3f4ec]">
          Style deck complete!
        </h3>
        <p className="mt-1 text-sm text-white/60">
          You liked <span className="font-semibold text-[#a3b840]">{likedItems.length}</span>{" "}
          {likedItems.length === 1 ? "style" : "styles"}.
        </p>

        {likedItems.length > 0 && (
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {likedItems.map((item) => (
              <span
                key={item.id}
                className="rounded-full border border-[#a3b840]/35 bg-[#a3b840]/12 px-3 py-1 text-xs font-medium text-[#d4e37b]"
              >
                ❤️ {item.title}
              </span>
            ))}
          </div>
        )}

        <button
          className="mt-5 inline-flex items-center gap-2 rounded-lg border border-white/12 px-3.5 py-2 text-xs font-semibold text-white/70 transition hover:border-[#a3b840]/40 hover:text-[#c8db5a]"
          onClick={handleResetDeck}
          type="button"
        >
          <RotateCcw size={13} />
          Swipe deck again
        </button>
      </div>
    );
  }

  const cardTransform = exitDirection
    ? `translateX(${exitDirection === "right" ? 420 : -420}px) rotate(${exitDirection === "right" ? 18 : -18}deg)`
    : `translate(${dragOffset.x}px, ${dragOffset.y}px) rotate(${dragOffset.x * 0.045}deg)`;

  return (
    <div className="flex flex-col items-center">
      {/* Progress pill */}
      <div className="mb-3 flex w-full max-w-[540px] items-center justify-between text-xs text-white/50">
        <span>
          Card {cards.length - remainingCards.length + 1} of {cards.length}
          {hasMore ? "+" : ""}
        </span>
        <span className="font-medium text-[#a3b840]">
          ❤️ {likedIds.length} liked
        </span>
      </div>

      {/* Card Stack */}
      <div className="relative h-[380px] w-full max-w-[540px] select-none sm:h-[430px]">
        {/* Next card underneath */}
        {nextCard && (
          <div className="absolute inset-0 scale-[0.95] translate-y-2.5 overflow-hidden rounded-2xl border border-white/10 bg-[#1a1d17] opacity-60 transition-transform duration-300">
            <WebsiteMockupPreview item={nextCard} />
          </div>
        )}

        {/* Active draggable card */}
        <div
          className="absolute inset-0 cursor-grab active:cursor-grabbing overflow-hidden rounded-2xl border border-white/15 bg-[#1a1d17] shadow-2xl shadow-black/50 touch-none"
          onPointerCancel={handlePointerUp}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          style={{
            transform: cardTransform,
            opacity: exitDirection ? 0 : 1,
            transition: isDragging
              ? "none"
              : "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease",
          }}
        >
          <div className="flex h-full flex-col">
            <div className="relative flex-1 overflow-hidden">
              <WebsiteMockupPreview item={activeCard} />

              {/* LIKE / PASS stamps */}
              <div
                className="pointer-events-none absolute left-4 top-4 -rotate-12 rounded-lg border-2 border-[#a3b840] bg-[#111310]/85 px-3 py-1 text-sm font-extrabold tracking-widest text-[#a3b840]"
                style={{ opacity: exitDirection === "right" ? 1 : likeOpacity }}
              >
                LIKE
              </div>
              <div
                className="pointer-events-none absolute right-4 top-4 rotate-12 rounded-lg border-2 border-rose-400 bg-[#111310]/85 px-3 py-1 text-sm font-extrabold tracking-widest text-rose-400"
                style={{ opacity: exitDirection === "left" ? 1 : passOpacity }}
              >
                PASS
              </div>
            </div>

            {/* Card Footer Info (only for fallback mockup cards without a real image) */}
            {!activeCard.imageUrl && (
              <div className="border-t border-white/10 bg-[#151812] px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-[#f3f4ec]">{activeCard.title}</h4>
                  <div className="flex gap-1">
                    {activeCard.tags.slice(0, 2).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md bg-white/6 px-2 py-0.5 text-[10px] font-medium text-white/65"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
                <p className="mt-0.5 text-xs text-white/55">{activeCard.subtitle}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="mt-5 flex items-center gap-4">
        <button
          aria-label="Pass style"
          className="motion-lift flex h-12 w-12 items-center justify-center rounded-full border border-white/12 bg-[#1a1c16] text-rose-400 shadow-lg transition hover:border-rose-400/50 hover:bg-rose-400/10"
          onClick={() => commitDecision("left")}
          type="button"
        >
          <X size={20} />
        </button>

        <button
          aria-label="Undo last swipe"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-[#1a1c16] text-white/50 transition hover:border-white/25 hover:text-white disabled:opacity-30"
          disabled={history.length === 0}
          onClick={handleUndo}
          type="button"
        >
          <RotateCcw size={15} />
        </button>

        <button
          aria-label="Like style"
          className="motion-lift flex h-12 w-12 items-center justify-center rounded-full border border-[#a3b840]/40 bg-[#a3b840]/15 text-[#a3b840] shadow-lg transition hover:bg-[#a3b840] hover:text-[#111310]"
          onClick={() => commitDecision("right")}
          type="button"
        >
          <Heart size={20} />
        </button>
      </div>

      <p className="mt-2.5 text-[11px] text-white/40">
        Drag card or use <kbd className="rounded bg-white/8 px-1.5 py-0.5 font-mono text-[10px]">←</kbd>{" "}
        <kbd className="rounded bg-white/8 px-1.5 py-0.5 font-mono text-[10px]">→</kbd> arrow keys
      </p>
    </div>
  );
}
