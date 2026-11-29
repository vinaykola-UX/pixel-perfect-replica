import { createFileRoute } from "@tanstack/react-router";
import { SettingsScreen } from "@/features/settings/settings";
import { leafHead } from "@/components/puchuuu/shared";
export const Route = createFileRoute("/settings")({
  head: () =>
    leafHead(
      "Settings",
      "Personalize PUCHUUU, review privacy and permissions, and export or delete your prototype session data.",
    ),
  component: SettingsScreen,
});
