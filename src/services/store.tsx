import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { createPrototypeServices } from "./prototype";

import type {
  Memory,
  Reminder,
  Message,
  ActionLog,
  Preferences,
} from "@/types/puchuuu";

const STORAGE_KEY = "puchuuu:local-state:v1";

const defaultPreferences: Preferences = {
  name: "",
  temporaryName: "",
  language: "Mixed / automatic",
  tone: "Adaptive",
  greetings: false,
  greetingFrequency: "Once per time period",
  morning: "",
  afternoon: "",
  evening: "",
  night: "",
  quietStart: "22:00",
  quietEnd: "07:00",
  voiceOutput: false,
};

interface PersistedState {
  version: 1;
  preferences: Preferences;
  messages: Message[];
  activity: ActionLog[];
  onboarded: boolean;
  memories: Memory[];
  reminders: Reminder[];
}

function readStorage(): Partial<PersistedState> | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (!raw) return null;

    const data = JSON.parse(raw);

    if (!data || data.version !== 1) return null;

    return {
      preferences: {
        ...defaultPreferences,
        ...(data.preferences ?? {}),
      },
      messages: Array.isArray(data.messages) ? data.messages : [],
      activity: Array.isArray(data.activity) ? data.activity : [],
      onboarded: Boolean(data.onboarded),
      memories: Array.isArray(data.memories) ? data.memories : [],
      reminders: Array.isArray(data.reminders) ? data.reminders : [],
    };
  } catch {
    return null;
  }
}

function saveStorage(data: PersistedState) {
  if (typeof window === "undefined") return;

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (error) {
    console.error("Puchuuu storage error:", error);
  }
}

function usePrototypeValue() {
  const [services] = useState(createPrototypeServices);

  const [revision, setRevision] = useState(0);

  const [preferences, setPreferences] =
    useState<Preferences>(defaultPreferences);

  const [messages, setMessages] = useState<Message[]>([]);

  const [activity, setActivity] = useState<ActionLog[]>([]);

  const [onboarded, setOnboarded] = useState(false);

  const [notice, setNotice] = useState("");

  const [hydrated, setHydrated] = useState(false);

  // Restore saved data when the application starts.
  useEffect(() => {
    const saved = readStorage();

    if (saved) {
      setPreferences(saved.preferences ?? defaultPreferences);
      setMessages(saved.messages ?? []);
      setActivity(saved.activity ?? []);
      setOnboarded(saved.onboarded ?? false);

      for (const memory of saved.memories ?? []) {
        services.memories.put(memory);
      }

      for (const reminder of saved.reminders ?? []) {
        services.reminders.put(reminder);
      }

      setRevision((value) => value + 1);
    }

    setHydrated(true);
  }, [services]);

  // Save changes automatically.
  useEffect(() => {
    if (!hydrated) return;

    saveStorage({
      version: 1,
      preferences,
      messages,
      activity,
      onboarded,
      memories: services.memories.list(),
      reminders: services.reminders.list(),
    });
  }, [
    hydrated,
    preferences,
    messages,
    activity,
    onboarded,
    revision,
    services,
  ]);

  const refresh = () => {
    setRevision((value) => value + 1);
  };

  const putMemory = (item: Memory) => {
    services.memories.put(item);
    refresh();
  };

  const removeMemory = (id: string) => {
    services.memories.remove(id);

    for (const memory of services.memories.list()) {
      if (memory.relatedIds.includes(id)) {
        services.memories.put({
          ...memory,
          relatedIds: memory.relatedIds.filter(
            (relatedId) => relatedId !== id,
          ),
        });
      }
    }

    refresh();
  };

  const putReminder = (item: Reminder) => {
    services.reminders.put(item);
    refresh();
  };

  const removeReminder = (id: string) => {
    services.reminders.remove(id);
    refresh();
  };

  const log = (
    requestedAction: string,
    status: ActionLog["status"],
    result: string,
  ) => {
    const id = crypto.randomUUID();

    setActivity((value) => [
      {
        id,
        requestedAction,
        status,
        result,
        createdAt: new Date().toISOString(),
      },
      ...value,
    ]);

    return id;
  };

  const updateLog = (
    id: string,
    status: ActionLog["status"],
    result: string,
  ) => {
    setActivity((value) =>
      value.map((item) =>
        item.id === id ? { ...item, status, result } : item,
      ),
    );
  };

  const addMessage = (
    role: Message["role"],
    content: string,
  ) => {
    setMessages((value) => [
      ...value,
      {
        id: crypto.randomUUID(),
        role,
        content,
        createdAt: new Date().toISOString(),
      },
    ]);
  };

  const clearMemories = () => {
    services.memories.clear();
    refresh();
  };

  const clearConversation = () => {
    setMessages([]);
  };

  const deleteAll = () => {
    services.memories.clear();
    services.reminders.clear();

    setMessages([]);
    setActivity([]);
    setPreferences(defaultPreferences);
    setOnboarded(false);

    refresh();
  };

  return {
    services,
    revision,

    memories: services.memories.list(),
    reminders: services.reminders.list(),

    preferences,
    setPreferences,

    messages,
    activity,

    onboarded,
    setOnboarded,

    notice,
    setNotice,

    putMemory,
    removeMemory,

    putReminder,
    removeReminder,

    log,
    updateLog,

    addMessage,

    clearMemories,
    clearConversation,
    deleteAll,
  };
}

type PrototypeValue = ReturnType<typeof usePrototypeValue>;

const PrototypeContext =
  createContext<PrototypeValue | null>(null);

export function PrototypeProvider({
  children,
}: {
  children: ReactNode;
}) {
  const value = usePrototypeValue();

  return (
    <PrototypeContext.Provider value={value}>
      {children}
    </PrototypeContext.Provider>
  );
}

export function usePrototype() {
  const value = useContext(PrototypeContext);

  if (!value) {
    throw new Error("PrototypeProvider is required");
  }

  return value;
}
