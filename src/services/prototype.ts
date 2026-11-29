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
export function createRepository<T extends { id: string }>(): Repository<T> {
  const rows = new Map<string, T>();
  return {
    list: () => [...rows.values()],
    put: (item) => {
      rows.set(item.id, item);
    },
    remove: (id) => {
      rows.delete(id);
    },
    clear: () => rows.clear(),
  };
}
function unavailable<T>(reason: string): Promise<Outcome<T>> {
  return Promise.resolve({ ok: false, reason });
}
export function createPrototypeServices() {
  const memories: MemoryRepository = { ...createRepository<Memory>(), persistent: false };
  const reminders: ReminderRepository = {
    ...createRepository<Reminder>(),
    persistent: false,
    schedule: () =>
      unavailable("Android notifications are not connected. No notification was scheduled."),
  };
  const ai: AIProvider = {
    connected: false,
    generate: () =>
      unavailable(
        "Local AI is not connected yet. Your message was not sent to a model or a cloud service.",
      ),
  };
  const voice: VoiceInputProvider = {
    connected: false,
    start: () => unavailable("Voice integration not connected yet. No audio was recorded."),
    stop: () => Promise.resolve(),
  };
  const speech: SpeechOutputProvider = {
    connected: false,
    speak: () => unavailable("Speech output is not connected yet."),
  };
  const android: AndroidActionProvider = {
    connected: false,
    execute: () =>
      unavailable("Android integration not connected yet. No phone action was performed."),
  };
  const permissions: PermissionProvider = {
    status: () => "not-connected",
    request: () =>
      unavailable("Native permissions are not connected. No permission was requested."),
  };
  const model: ModelManager = {
    status: "Not installed",
    sizeBytes: null,
    install: () => unavailable("No local model is integrated in this frontend milestone."),
    remove: () => unavailable("No model is installed."),
  };
  return { memories, reminders, ai, voice, speech, android, permissions, model };
}
export function explicitMemoryContent(text: string): string | null {
  const match = text
    .trim()
    .match(/^(?:remember this|save this|keep this in memory)\s*[:,-]?\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}
export function continuousListeningAllowed(batteryPercent: number, enabled: boolean): boolean {
  return enabled && batteryPercent >= 20;
}
export function reminderDate(date: string, time: string): string | null {
  if (!date || !time) return null;
  const parsed = new Date(`${date}T${time}`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}
export function reminderFilter(item: Reminder, filter: string, now: number): boolean {
  if (filter === "Completed") return item.completed;
  if (item.completed) return false;
  return filter === "Overdue"
    ? new Date(item.scheduledAt).getTime() < now
    : new Date(item.scheduledAt).getTime() >= now;
}
