import type { Metadata } from "next";
import OnboardingFlow from "./OnboardingFlow";

export const metadata: Metadata = {
  title: "Client Onboarding | Supercraft",
  description: "Quick, interactive Website-as-a-Service onboarding.",
};

export default function OnboardingPage() {
  return <OnboardingFlow />;
}
