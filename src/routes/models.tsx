import { createFileRoute } from "@tanstack/react-router";
import { ModelsScreen } from "@/features/settings/models";
import { leafHead } from "@/components/puchuuu/shared";
export const Route = createFileRoute("/models")({
  head: () =>
    leafHead(
      "Local model",
      "Review local AI model status and storage targets. No model or runtime is integrated in this frontend milestone.",
    ),
  component: ModelsScreen,
});
