import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import OnboardingFlow from "./OnboardingFlow";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Digital Partner Programme | Supercraft Onboarding",
  description: "Welcome to Supercraft's Digital Partner Programme — quick 3-minute creative onboarding.",
};

export default function OnboardingPage() {
  return (
    <div className={plusJakarta.className}>
      <OnboardingFlow />
    </div>
  );
}
