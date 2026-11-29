import { createFileRoute } from "@tanstack/react-router";
import { RemindersScreen } from "@/features/reminders/reminders";
import { leafHead } from "@/components/puchuuu/shared";
export const Route = createFileRoute("/reminders")({
  head: () =>
    leafHead(
      "Reminders",
      "Create and review session-only reminders. Android notifications and spoken reminders are not connected yet.",
    ),
  component: RemindersScreen,
});
