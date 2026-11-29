import { createFileRoute } from "@tanstack/react-router";
import { MemoriesScreen } from "@/features/memories/memories";
import { leafHead } from "@/components/puchuuu/shared";
export const Route = createFileRoute("/memories")({
  head: () =>
    leafHead(
      "Memories",
      "Choose what to remember, search and manage session-only memories in the PUCHUUU frontend prototype.",
    ),
  component: MemoriesScreen,
});
