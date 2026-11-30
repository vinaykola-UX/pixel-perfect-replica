export const categories = [
  "Personal",
  "People",
  "Education",
  "Projects",
  "Goals",
  "Dates",
  "Other",
] as const;

export type Category = (typeof categories)[number];

export type AssistantState =
  | "Ready"
  | "Listening"
  | "Processing"
  | "Offline"
  | "Error";

export type ActionStatus =
  | "Proposed"
  | "Awaiting confirmation"
  | "Completed"
  | "Failed"
  | "Cancelled";

export type ModelStatus =
  | "Not installed"
  | "Download available"
  | "Installed"
  | "Loading"
  | "Unavailable"
  | "Error";

export interface Memory {
  id: string;
  content: string;
  category: Category;
  source: "explicit";
  createdAt: string;
  updatedAt: string;
  pinned: boolean;
  relatedIds: string[];
}

export interface Reminder {
  id: string;
  title: string;
  description: string;
  scheduledAt: string;
  timezone: string;
  recurrence: "None" | "Daily" | "Weekly" | "Monthly";
  completed: boolean;
  notification: boolean;
  spoken: boolean;
  createdAt: string;
  updatedAt: string;
  nativeAlarmId: string | null;
}

export interface Message {
  id: string;
  role: "user" | "system" | "assistant";
  content: string;
  createdAt: string;
}

export interface ActionLog {
  id: string;
  requestedAction: string;
  status: ActionStatus;
  result: string;
  createdAt: string;
}

export interface Preferences {
  name: string;
  temporaryName: string;
  language: string;
  tone: string;
  greetings: boolean;
  greetingFrequency: string;
  morning: string;
  afternoon: string;
  evening: string;
  night: string;
  quietStart: string;
  quietEnd: string;
  voiceOutput: boolean;
}

export type Outcome<T> =
  | { ok: true; value: T }
  | { ok: false; reason: string };

export interface Repository<T extends { id: string }> {
  list(): T[];
  put(item: T): void;
  remove(id: string): void;
  clear(): void;
}

export interface MemoryRepository extends Repository<Memory> {
  persistent: boolean;
}

export interface ReminderRepository extends Repository<Reminder> {
  persistent: boolean;
  schedule(item: Reminder): Promise<Outcome<string>>;
}

export interface AIProvider {
  connected: boolean;
  generate(input: string): Promise<Outcome<string>>;
}

export interface VoiceInputProvider {
  connected: boolean;
  start(): Promise<Outcome<string>>;
  stop(): Promise<void>;
}

export interface SpeechOutputProvider {
  connected: boolean;
  speak(text: string): Promise<Outcome<void>>;
}

export interface AndroidActionProvider {
  connected: boolean;
  execute(action: string): Promise<Outcome<string>>;
}

export interface PermissionProvider {
  status(
    permission: string,
  ): "not-connected" | "granted" | "denied" | "not-requested";

  request(permission: string): Promise<Outcome<boolean>>;
}

export interface ModelManager {
  status: ModelStatus;
  sizeBytes: number | null;
  install(): Promise<Outcome<void>>;
  remove(): Promise<Outcome<void>>;
}
