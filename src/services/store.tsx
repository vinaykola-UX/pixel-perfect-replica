import { createContext, useContext, useState, type ReactNode } from "react";
import { createPrototypeServices } from "./prototype";
import type { Memory, Reminder, Message, ActionLog, Preferences } from "@/types/puchuuu";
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
function usePrototypeValue() {
  const [services] = useState(createPrototypeServices);
  const [revision, setRevision] = useState(0);
  const [preferences, setPreferences] = useState<Preferences>(defaultPreferences);
  const [messages, setMessages] = useState<Message[]>([]);
  const [activity, setActivity] = useState<ActionLog[]>([]);
  const [onboarded, setOnboarded] = useState(false);
  const [notice, setNotice] = useState("");
  const refresh = () => setRevision((v) => v + 1);
  const putMemory = (item: Memory) => {
    services.memories.put(item);
    refresh();
  };
  const removeMemory = (id: string) => {
    services.memories.remove(id);
    for (const memory of services.memories.list()) {
      if (memory.relatedIds.includes(id))
        services.memories.put({
          ...memory,
          relatedIds: memory.relatedIds.filter((relatedId) => relatedId !== id),
        });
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
  const log = (requestedAction: string, status: ActionLog["status"], result: string) => {
    const id = crypto.randomUUID();
    setActivity((v) => [
      { id, requestedAction, status, result, createdAt: new Date().toISOString() },
      ...v,
    ]);
    return id;
  };
  const updateLog = (id: string, status: ActionLog["status"], result: string) =>
    setActivity((v) => v.map((item) => (item.id === id ? { ...item, status, result } : item)));
  const addMessage = (role: Message["role"], content: string) =>
    setMessages((v) => [
      ...v,
      { id: crypto.randomUUID(), role, content, createdAt: new Date().toISOString() },
    ]);
  const clearMemories = () => {
    services.memories.clear();
    refresh();
  };
  const clearConversation = () => setMessages([]);
  const deleteAll = () => {
    services.memories.clear();
    services.reminders.clear();
    setMessages([]);
    setActivity([]);
    setPreferences(defaultPreferences);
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
const PrototypeContext = createContext<PrototypeValue | null>(null);
export function PrototypeProvider({ children }: { children: ReactNode }) {
  const value = usePrototypeValue();
  return <PrototypeContext.Provider value={value}>{children}</PrototypeContext.Provider>;
}
export function usePrototype() {
  const value = useContext(PrototypeContext);
  if (!value) throw new Error("PrototypeProvider is required");
  return value;
}
