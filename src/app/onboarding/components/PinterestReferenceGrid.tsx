"use client";

import { ArrowLeft, ArrowRight, Check, Loader2, Sparkles, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { WebsiteReferenceItem } from "../types";

const MAX_SELECTIONS = 3;

interface PinterestReferenceGridProps {
  cards: WebsiteReferenceItem[];
  likedIds: string[];
  onChange: (likedIds: string[]) => void;
  onContinue: () => void;
  onBack?: () => void;
  loading?: boolean;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
}

function ReferenceCardVisual({ item }: { item: WebsiteReferenceItem }) {
  const { preview, imageUrl, thumbnailUrl, title } = item;
  const [activeSrc, setActiveSrc] = useState<string | null>(imageUrl || thumbnailUrl || null);

  useEffect(() => {
    setActiveSrc(imageUrl || thumbnailUrl || null);
  }, [imageUrl, item.id, thumbnailUrl]);

  if (activeSrc) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        alt={title}
        className="block w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02]"
        loading="lazy"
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
    );
  }

  return (
    <div
      className="flex min-h-[240px] w-full flex-col justify-between p-5 select-none"
      style={{ backgroundColor: preview.bg, color: preview.text }}
    >
      <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: `${preview.muted}28` }}>
        <div className="flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full opacity-50" style={{ backgroundColor: preview.muted }} />
          <span className="h-1.5 w-1.5 rounded-full opacity-50" style={{ backgroundColor: preview.muted }} />
        </div>
        <span
          className="rounded-full px-2 py-0.5 text-[9px] font-semibold"
          style={{ backgroundColor: preview.accent, color: preview.bg }}
        >
          {preview.cta}
        </span>
      </div>
      <div className="py-5">
        <p className="text-base font-bold leading-snug">{preview.headline}</p>
      </div>
      <div className="text-xs font-semibold opacity-80">{title}</div>
    </div>
  );
}

export default function PinterestReferenceGrid({
  cards,
  likedIds,
  onChange,
  onContinue,
  onBack,
  loading = false,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
}: PinterestReferenceGridProps) {
  const [limitHitId, setLimitHitId] = useState<string | null>(null);
  const [showLimitBanner, setShowLimitBanner] = useState(false);

  const handleToggle = (id: string) => {
    const isSelected = likedIds.includes(id);
    if (isSelected) {
      setShowLimitBanner(false);
      onChange(likedIds.filter((item) => item !== id));
      return;
    }

    if (likedIds.length >= MAX_SELECTIONS) {
      setLimitHitId(id);
      setShowLimitBanner(true);
      window.setTimeout(() => setLimitHitId(null), 380);
      return;
    }

    setShowLimitBanner(false);
    onChange([...likedIds, id]);
  };

  if (loading && cards.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-3xl border border-white/10 bg-[#171914] px-6 py-20 text-center">
        <Loader2 className="animate-spin text-[#a3b840]" size={28} />
        <p className="mt-3 text-base font-bold text-[#f3f4ec]">
          Pulling fresh design inspiration...
        </p>
        <p className="mt-1 text-xs text-white/50">
          Matching real layouts to your industry
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Sticky Action & Selection Bar */}
      <div className="sticky top-2.5 z-20 flex flex-col gap-2.5 rounded-2xl border border-white/12 bg-[#171914]/95 px-4 py-3 shadow-xl shadow-black/45 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Sparkles className="text-[#a3b840]" size={14} />
          <span className="font-bold text-[#f3f4ec]">
            Pick up to {MAX_SELECTIONS} ({likedIds.length}/{MAX_SELECTIONS})
          </span>
          {likedIds.map((id, idx) => (
            <button
              key={id}
              className="inline-flex items-center gap-1 rounded-full border border-[#a3b840]/40 bg-[#a3b840]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#d4e37b] transition hover:bg-[#a3b840]/25"
              onClick={() => handleToggle(id)}
              title="Click to remove"
              type="button"
            >
              #{idx + 1}
              <X size={11} />
            </button>
          ))}
          {showLimitBanner && (
            <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
              Max 3 reached — tap a pick to swap
            </span>
          )}
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto">
          {onBack && (
            <button
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 px-3 py-2.5 text-xs font-semibold text-white/70 transition hover:border-white/25 hover:text-white"
              onClick={onBack}
              type="button"
            >
              <ArrowLeft size={14} />
              Back
            </button>
          )}
          <button
            className={`motion-lift inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition sm:flex-initial ${
              likedIds.length > 0
                ? "bg-[#a3b840] text-[#111310] shadow-lg shadow-[#a3b840]/20 hover:bg-[#b5cb4b]"
                : "border border-white/15 bg-white/8 text-white/85 hover:border-[#a3b840]/50 hover:text-[#d4e37b]"
            }`}
            onClick={onContinue}
            type="button"
          >
            {likedIds.length > 0 ? (
              <>
                Done ({likedIds.length}/{MAX_SELECTIONS})
                <ArrowRight size={14} />
              </>
            ) : (
              <>
                Skip, I have my own references
                <ArrowRight size={14} />
              </>
            )}
          </button>
        </div>
      </div>

      {/* 2-Column Pinterest Masonry Grid */}
      <div className="columns-1 gap-5 sm:columns-2">
        {cards.map((card) => {
          const pickIndex = likedIds.indexOf(card.id);
          const isSelected = pickIndex >= 0;
          const isShaking = limitHitId === card.id;

          return (
            <button
              key={card.id}
              className={`group relative mb-5 block w-full break-inside-avoid overflow-hidden rounded-2xl border text-left transition-all duration-200 ${
                isSelected
                  ? "border-[#a3b840] ring-2 ring-[#a3b840] shadow-xl shadow-[#a3b840]/20"
                  : "border-white/10 hover:border-white/30"
              } ${isShaking ? "motion-shake" : ""}`}
              onClick={() => handleToggle(card.id)}
              type="button"
            >
              <ReferenceCardVisual item={card} />

              {/* Subtle hover / selected tint */}
              <div
                className={`pointer-events-none absolute inset-0 transition-opacity duration-200 ${
                  isSelected
                    ? "bg-[#a3b840]/12 opacity-100"
                    : "bg-black/20 opacity-0 group-hover:opacity-100"
                }`}
              />

              {/* Top-right selection badge */}
              <div
                className={`absolute right-3 top-3 flex h-8 min-w-8 items-center justify-center rounded-full px-2.5 text-xs font-extrabold shadow-lg transition-all duration-200 ${
                  isSelected
                    ? "scale-100 bg-[#a3b840] text-[#111310]"
                    : "scale-90 border border-white/25 bg-[#111310]/75 text-white/85 opacity-0 backdrop-blur-sm group-hover:scale-100 group-hover:opacity-100"
                }`}
              >
                {isSelected ? (
                  <span className="inline-flex items-center gap-1">
                    <Check size={13} strokeWidth={3} />
                    {pickIndex + 1}
                  </span>
                ) : (
                  "Pick"
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Explicit Load More Button (no auto-load) */}
      <div className="flex flex-col items-center justify-center pt-2">
        {hasMore && onLoadMore ? (
          <button
            className="motion-lift inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#171914] px-6 py-3 text-xs font-bold text-[#f3f4ec] transition hover:border-[#a3b840]/50 hover:text-[#c8db5a] disabled:opacity-50"
            disabled={loadingMore}
            onClick={onLoadMore}
            type="button"
          >
            {loadingMore ? (
              <>
                <Loader2 className="animate-spin text-[#a3b840]" size={14} />
                Loading more styles...
              </>
            ) : (
              "Load More Inspiration"
            )}
          </button>
        ) : cards.length > 0 ? (
          <p className="text-xs text-white/40">You&apos;ve seen all curated styles for this industry.</p>
        ) : null}
      </div>
    </div>
  );
}
