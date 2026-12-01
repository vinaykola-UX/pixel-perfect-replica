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
  downloadLocalModel,
  removeLocalModel,
} from "@/services/local-llm";

import {
  getVoicePlugin,
  startWakeWord,
  stopWakeWord,
  listenToWakeWord,
} from "@/services/native-voice";

export {
  startWakeWord,
  stopWakeWord,
  listenToWakeWord,
};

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

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "An unexpected error occurred.";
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

  // LOCAL QWEN AI

  const ai: AIProvider = {
    connected: isLocalLlmAvailable(),

    async generate(input) {
      try {
        if (!isLocalLlmAvailable()) {
          return {
            ok: false,
            reason: "Local AI plugin is unavailable. Install the Android APK.",
          };
        }

        const status = await getLocalLlmStatus();

        if (!status.installed) {
          return {
            ok: false,
            reason:
              "No model installed. Open Model Manager to download it.",
          };
        }

        if (!status.loaded) {
          return {
            ok: false,
            reason:
              "The model is not loaded. Load it in Model Manager first.",
          };
        }

        const response = await generateLocalResponse(input);

        return {
          ok: true,
          value: response,
        };
      } catch (error) {
        return {
          ok: false,
          reason: errorMessage(error),
        };
      }
    },
  };

  // NATIVE VOICE INPUT

  const voicePlugin = getVoicePlugin();

  const voice: VoiceInputProvider = {
    connected: voicePlugin !== null,

    async start() {
      try {
        const plugin = getVoicePlugin();

        if (!plugin) {
          return {
            ok: false,
            reason:
              "Native voice is unavailable. Install the latest Puchuuu Android APK.",
          };
        }

        const status = await plugin.getStatus();

        if (status.microphonePermission !== "granted") {
          return {
            ok: false,
            reason:
              "Microphone permission is required. Enable it in Settings.",
          };
        }

        if (!status.onDeviceRecognitionAvailable) {
          return {
            ok: false,
            reason:
              "On-device speech recognition is unavailable. Install an offline speech recognition language pack on your phone.",
          };
        }

        const result = await plugin.startListening();
        const transcript = result.text?.trim();

        if (!transcript) {
          return {
            ok: false,
            reason:
              "No speech was recognized. Please try again.",
          };
        }

        return {
          ok: true,
          value: transcript,
        };
      } catch (error) {
        return {
          ok: false,
          reason: errorMessage(error),
        };
      }
    },

    async stop() {
      try {
        await getVoicePlugin()?.stopListening();
      } catch {
        // Recognition may already have ended.
      }
    },
  };

  // NATIVE TEXT TO SPEECH

  const speech: SpeechOutputProvider = {
    connected: voicePlugin !== null,

    async speak(text) {
      try {
        const plugin = getVoicePlugin();

        if (!plugin) {
          return {
            ok: false,
            reason: "Native speech output is unavailable.",
          };
        }

        await plugin.speak({ text });

        return {
          ok: true,
          value: undefined,
        };
      } catch (error) {
        return {
          ok: false,
          reason: errorMessage(error),
        };
      }
    },
  };

  // ANDROID ACTIONS

  const android: AndroidActionProvider = {
    connected: false,

    execute: () =>
      unavailable(
        "Android integration not connected yet. No phone action was performed.",
      ),
  };

  // PERMISSIONS

  const permissions: PermissionProvider = {
    status: () => "not-connected",

    request: () =>
      unavailable(
        "Native permissions are not connected. No permission was requested.",
      ),
  };

  // LOCAL MODEL MANAGER

  const model: ModelManager = {
    status: "Not installed",
    sizeBytes: null,

    async install() {
      try {
        if (!isLocalLlmAvailable()) {
          return {
            ok: false,
            reason:
              "Open Puchuuu using its Android APK to install the model.",
          };
        }

        await downloadLocalModel();

        return {
          ok: true,
          value: undefined,
        };
      } catch (error) {
        return {
          ok: false,
          reason: errorMessage(error),
        };
      }
    },

    async remove() {
      try {
        if (!isLocalLlmAvailable()) {
          return {
            ok: false,
            reason:
              "The Android local AI plugin is unavailable.",
          };
        }

        await removeLocalModel();

        return {
          ok: true,
          value: undefined,
        };
      } catch (error) {
        return {
          ok: false,
          reason: errorMessage(error),
        };
      }
    },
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

// EXPLICIT MEMORY DETECTION

export function explicitMemoryContent(
  text: string,
): string | null {
  const match = text
    .trim()
    .match(
      /^(?:remember this|save this|keep this in memory)\s*[:,-]?\s+(.+)$/i,
    );

  return match?.[1]?.trim() || null;
}

// BATTERY POLICY

export function continuousListeningAllowed(
  batteryPercent: number,
  enabled: boolean,
): boolean {
  return enabled && batteryPercent >= 20;
}

// REMINDER DATE

export function reminderDate(
  date: string,
  time: string,
): string | null {
  if (!date || !time) return null;

  const parsed = new Date(`${date}T${time}`);

  return Number.isNaN(parsed.getTime())
    ? null
    : parsed.toISOString();
}

// REMINDER FILTER

export function reminderFilter(
  item: Reminder,
  filter: string,
  now: number,
): boolean {
  if (filter === "Completed") {
    return item.completed;
  }

  if (item.completed) {
    return false;
  }

  return filter === "Overdue"
    ? new Date(item.scheduledAt).getTime() < now
    : new Date(item.scheduledAt).getTime() >= now;
}
