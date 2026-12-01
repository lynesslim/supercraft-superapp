"use client";

import type { VibeSlidersState } from "../types";

interface VibeSlidersProps {
  value: VibeSlidersState;
  onChange: (next: VibeSlidersState) => void;
}

const SPECTRUMS: {
  key: keyof VibeSlidersState;
  leftLabel: string;
  rightLabel: string;
  hint: string;
}[] = [
  {
    key: "classicToModern",
    leftLabel: "Classic & Timeless",
    rightLabel: "Modern & Cutting-Edge",
    hint: "Overall typography & layout energy",
  },
  {
    key: "playfulToFormal",
    leftLabel: "Playful & Approachable",
    rightLabel: "Formal & Authoritative",
    hint: "Voice, tone, and visual personality",
  },
  {
    key: "minimalToRich",
    leftLabel: "Minimal & Airy",
    rightLabel: "Rich & Information-Dense",
    hint: "How much detail visitors see at once",
  },
];

export default function VibeSliders({ value, onChange }: VibeSlidersProps) {
  return (
    <div className="space-y-6">
      {SPECTRUMS.map((item) => {
        const current = value[item.key];
        const leansLeft = current < 40;
        const leansRight = current > 60;

        return (
          <div
            key={item.key}
            className="rounded-2xl border border-white/10 bg-[#171a14] p-4 sm:p-5"
          >
            <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
              <span className={`font-semibold transition ${leansLeft ? "text-[#c8db5a]" : "text-white/65"}`}>
                {item.leftLabel}
              </span>
              <span className={`font-semibold text-right transition ${leansRight ? "text-[#c8db5a]" : "text-white/65"}`}>
                {item.rightLabel}
              </span>
            </div>

            <div className="relative mt-4 flex items-center">
              <input
                aria-label={`${item.leftLabel} to ${item.rightLabel}`}
                className="h-2 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-[#a3b840]"
                max={100}
                min={0}
                onChange={(e) =>
                  onChange({
                    ...value,
                    [item.key]: Number(e.target.value),
                  })
                }
                type="range"
                value={current}
              />
            </div>

            <div className="mt-2 flex items-center justify-between text-[11px] text-white/40">
              <span>{item.hint}</span>
              <span className="font-mono text-[#a3b840]">{current}%</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
