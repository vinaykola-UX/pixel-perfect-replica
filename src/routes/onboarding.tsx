import { createFileRoute } from "@tanstack/react-router";
import { OnboardingScreen } from "@/features/settings/onboarding";
import { leafHead } from "@/components/puchuuu/shared";
export const Route = createFileRoute("/onboarding")({
  head: () =>
    leafHead(
      "Welcome",
      "Choose what PUCHUUU should call you and your preferred language. No name is inferred and no permissions are requested.",
    ),
  component: OnboardingScreen,
});
