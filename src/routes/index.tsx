import { createFileRoute } from "@tanstack/react-router";
import { AssistantScreen } from "@/features/assistant/assistant";
import { leafHead } from "@/components/puchuuu/shared";
export const Route = createFileRoute("/")({
  head: () =>
    leafHead(
      "Your assistant",
      "PUCHUUU is your private personal companion. Explore the assistant UI with voice and local AI integrations clearly marked as not connected.",
    ),
  component: AssistantScreen,
});
