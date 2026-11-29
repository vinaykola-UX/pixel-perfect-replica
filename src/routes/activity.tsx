import { createFileRoute } from "@tanstack/react-router";
import { ActivityScreen } from "@/features/assistant/activity";
import { leafHead } from "@/components/puchuuu/shared";
export const Route = createFileRoute("/activity")({
  head: () =>
    leafHead(
      "Activity",
      "Review requested actions and their actual outcomes in PUCHUUU. Native actions remain unconnected.",
    ),
  component: ActivityScreen,
});
