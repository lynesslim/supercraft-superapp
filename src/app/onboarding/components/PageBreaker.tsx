"use client";

import { ArrowLeft, ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
import ConfettiBurst from "./ConfettiBurst";

interface PageBreakerProps {
  badge: string;
  title: string;
  subtitle: string;
  progressPercent: number;
  onContinue: () => void;
  onBack?: () => void;
}

export default function PageBreaker({
  badge,
  title,
  subtitle,
  progressPercent,
  onContinue,
  onBack,
}: PageBreakerProps) {
  return (
    <div className="motion-pop relative flex flex-col items-center py-6 text-center">
      <ConfettiBurst variant="milestone" />

      {/* Animated pulsing rings + floating sparkles */}
      <div className="relative flex h-28 w-28 items-center justify-center">
        <span className="absolute inset-0 animate-ping rounded-full bg-[#a3b840]/20 [animation-duration:2s]" />
        <span className="absolute inset-2 animate-pulse rounded-full border border-[#a3b840]/35 bg-[#a3b840]/10" />
        <span className="absolute -right-1 top-2 h-2.5 w-2.5 animate-bounce rounded-full bg-[#c8db5a] [animation-delay:150ms]" />
        <span className="absolute -left-1 bottom-3 h-2 w-2 animate-bounce rounded-full bg-[#a3b840] [animation-delay:400ms]" />
        <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-[#a3b840] text-[#111310] shadow-xl shadow-[#a3b840]/30 transition-transform duration-500 hover:scale-105">
          {progressPercent >= 75 ? <Sparkles size={28} /> : <CheckCircle2 size={28} />}
        </div>
      </div>

      <span className="mt-5 inline-flex items-center gap-2 rounded-full border border-[#a3b840]/35 bg-[#a3b840]/15 px-4 py-1 text-xs font-semibold uppercase tracking-widest text-[#c8db5a] shadow-sm shadow-[#a3b840]/10">
        {badge} · {progressPercent}% Complete
      </span>

      <div className="mt-4 h-1.5 w-44 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#a3b840] to-[#c8db5a] transition-all duration-700 ease-out"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <h2 className="mt-5 max-w-md text-2xl font-bold tracking-tight text-[#f3f4ec] sm:text-3xl">
        {title}
      </h2>

      <p className="mt-2.5 max-w-md text-sm leading-relaxed text-white/60 sm:text-base">
        {subtitle}
      </p>

      <div className="mt-8 flex items-center justify-center gap-3">
        {onBack && (
          <button
            className="inline-flex items-center gap-2 rounded-xl border border-white/12 px-4 py-3.5 text-xs font-semibold text-white/65 transition hover:border-white/25 hover:text-white"
            onClick={onBack}
            type="button"
          >
            <ArrowLeft size={15} />
            Back
          </button>
        )}
        <button
          className="motion-lift inline-flex items-center gap-2.5 rounded-xl bg-[#a3b840] px-6 py-3.5 text-sm font-extrabold text-[#111310] shadow-lg shadow-[#a3b840]/20 transition hover:bg-[#b5cb4b]"
          onClick={onContinue}
          type="button"
        >
          Keep going
          <ArrowRight size={17} />
        </button>
      </div>
    </div>
  );
}
