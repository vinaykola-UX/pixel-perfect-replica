import type {
  Repository,
  Memory,
  Reminder,
  MemoryRepository,
  ReminderRepository,
  AIProvider,
  VoiceInputProvider,
  SpeechOutputProvider,
  AndroidActionProvider,
  PermissionProvider,
  ModelManager,
  Outcome,
} from "@/types/puchuuu";

import {
  isLocalLlmAvailable,
  getLocalLlmStatus,
  generateLocalResponse,
} from "@/services/local-llm";

export function createRepository<T extends { id: string }>(): Repository<T> {
  const rows = new Map<string, T>();

  return {
    list: () => [...rows.values()],
    put: (item) => rows.set(item.id, item),
    remove: (id) => rows.delete(id),
    clear: () => rows.clear(),
  };
}

function unavailable<T>(reason: string): Promise<Outcome<T>> {
  return Promise.resolve({ ok: false, reason });
}

export function createPrototypeServices() {
  const memories: MemoryRepository = {
    ...createRepository<Memory>(),
    persistent: false,
  };

  const reminders: ReminderRepository = {
    ...createRepository<Reminder>(),
    persistent: false,
    schedule: () =>
      unavailable(
        "Android notifications are not connected. No notification was scheduled.",
      ),
  };

  const ai: AIProvider = {
    connected: isLocalLlmAvailable(),

    async generate(input) {
      try {
        if (!isLocalLlmAvailable()) {
          return {
            ok: false,
            reason:
              "Puchuuu's native AI plugin is unavailable. Install the latest Android APK.",
          };
        }

        const status = await getLocalLlmStatus();

        if (!status.installed) {
          return {
            ok: false,
            reason: "No local model is installed. Open Model Manager to download it.",
          };
        }

        if (!status.loaded) {
          return {
            ok: false,
            reason: "The local model is installed but not loaded. Load it in Model Manager.",
          };
        }

        const response = await generateLocalResponse(input);

        return { ok: true, value: response };
      } catch (error) {
        return {
          ok: false,
          reason:
            error instanceof Error
              ? error.message
              : "Local AI generation failed.",
        };
      }
    },
  };

  const voice: VoiceInputProvider = {
    connected: false,
    start: () =>
      unavailable("Voice integration not connected yet. No audio was recorded."),
    stop: () => Promise.resolve(),
  };

  const speech: SpeechOutputProvider = {
    connected: false,
    speak: () => unavailable("Speech output is not connected yet."),
  };

  const android: AndroidActionProvider = {
    connected: false,
    execute: () =>
      unavailable(
        "Android integration not connected yet. No phone action was performed.",
      ),
  };

  const permissions: PermissionProvider = {
    status: () => "not-connected",
    request: () =>
      unavailable("Native permissions are not connected. No permission was requested."),
  };

  const model: ModelManager = {
    status: "Not installed",
    sizeBytes: null,
    install: () => unavailable("Use Model Manager to install the local model."),
    remove: () => unavailable("Model removal is not connected yet."),
  };

  return {
    memories,
    reminders,
    ai,
    voice,
    speech,
    android,
    permissions,
    model,
  };
}

export function explicitMemoryContent(text: string): string | null {
  const match = text
    .trim()
    .match(/^(?:remember this|save this|keep this in memory)\s*[:,-]?\s+(.+)$/i);

  return match?.[1]?.trim() || null;
}

export function continuousListeningAllowed(
  batteryPercent: number,
  enabled: boolean,
): boolean {
  return enabled && batteryPercent >= 20;
}

export function reminderDate(date: string, time: string): string | null {
  if (!date || !time) return null;

  const parsed = new Date(`${date}T${time}`);

  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export function reminderFilter(
  item: Reminder,
  filter: string,
  now: number,
): boolean {
  if (filter === "Completed") return item.completed;
  if (item.completed) return false;

  return filter === "Overdue"
    ? new Date(item.scheduledAt).getTime() < now
    : new Date(item.scheduledAt).getTime() >= now;
}
