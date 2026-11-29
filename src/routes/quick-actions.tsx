import { createFileRoute } from "@tanstack/react-router";
import { QuickActionsScreen } from "@/features/assistant/assistant";
import { leafHead } from "@/components/puchuuu/shared";
export const Route = createFileRoute("/quick-actions")({
  head: () =>
    leafHead(
      "Quick actions",
      "Explore PUCHUUU Android action placeholders. No apps are opened, messages sent or timers started.",
    ),
  component: QuickActionsScreen,
});
