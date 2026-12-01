"use client";

import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";

interface PageBreakerProps {
  badge: string;
  title: string;
  subtitle: string;
  progressPercent: number;
  onContinue: () => void;
}

export default function PageBreaker({
  badge,
  title,
  subtitle,
  progressPercent,
  onContinue,
}: PageBreakerProps) {
  return (
    <div className="motion-pop flex flex-col items-center py-6 text-center">
      {/* Animated pulsing rings */}
      <div className="relative flex h-24 w-24 items-center justify-center">
        <span className="absolute inset-0 animate-ping rounded-full bg-[#a3b840]/15 [animation-duration:2.2s]" />
        <span className="absolute inset-2 rounded-full border border-[#a3b840]/30 bg-[#a3b840]/10" />
        <div className="relative flex h-14 w-14 items-center justify-center rounded-full bg-[#a3b840] text-[#111310] shadow-xl shadow-[#a3b840]/20">
          {progressPercent >= 75 ? <Sparkles size={26} /> : <CheckCircle2 size={26} />}
        </div>
      </div>

      <span className="mt-6 inline-flex items-center gap-2 rounded-full border border-[#a3b840]/30 bg-[#a3b840]/12 px-3.5 py-1 text-xs font-semibold uppercase tracking-widest text-[#c8db5a]">
        {badge} · {progressPercent}% Complete
      </span>

      <h2 className="mt-4 max-w-md text-2xl font-bold tracking-tight text-[#f3f4ec] sm:text-3xl">
        {title}
      </h2>

      <p className="mt-2.5 max-w-md text-sm leading-relaxed text-white/60 sm:text-base">
        {subtitle}
      </p>

      <button
        className="motion-lift mt-8 inline-flex items-center gap-2.5 rounded-xl bg-[#a3b840] px-6 py-3.5 text-sm font-bold text-[#111310] shadow-lg shadow-[#a3b840]/15 transition hover:bg-[#b5cb4b]"
        onClick={onContinue}
        type="button"
      >
        Keep going
        <ArrowRight size={17} />
      </button>
    </div>
  );
}
