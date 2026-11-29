import { describe, it, expect } from "vitest";
import {
  createPrototypeServices,
  explicitMemoryContent,
  continuousListeningAllowed,
  reminderDate,
  reminderFilter,
} from "@/services/prototype";
import type { Memory, Reminder } from "@/types/puchuuu";
const memory: Memory = {
  id: "one",
  content: "My exam is on Monday",
  category: "Education",
  source: "explicit",
  createdAt: "2026-11-29T10:00:00Z",
  updatedAt: "2026-11-29T10:00:00Z",
  pinned: false,
  relatedIds: [],
};
const reminder: Reminder = {
  id: "one",
  title: "Revise JDBC",
  description: "",
  scheduledAt: "2026-12-01T20:00:00Z",
  timezone: "UTC",
  recurrence: "None",
  completed: false,
  notification: false,
  spoken: false,
  createdAt: "2026-11-29T10:00:00Z",
  updatedAt: "2026-11-29T10:00:00Z",
  nativeAlarmId: null,
};
describe("PUCHUUU trust rules", () => {
  it("proposes memory only after explicit save intent", () => {
    expect(explicitMemoryContent("remember this: My exam is on Monday")).toBe(
      "My exam is on Monday",
    );
    expect(explicitMemoryContent("save this My exam is on Monday")).toBe("My exam is on Monday");
    expect(explicitMemoryContent("My exam is on Monday")).toBeNull();
    expect(explicitMemoryContent("remember this")).toBeNull();
  });
  it("does not create permanent memory or seed sample memories", () => {
    const services = createPrototypeServices();
    expect(services.memories.list()).toEqual([]);
    expect(services.memories.persistent).toBe(false);
    services.memories.put(memory);
    expect(services.memories.list()).toEqual([memory]);
    expect(createPrototypeServices().memories.list()).toEqual([]);
  });
  it("stops optional listening below 20 percent, and requires opt-in", () => {
    expect(continuousListeningAllowed(19, true)).toBe(false);
    expect(continuousListeningAllowed(20, true)).toBe(true);
    expect(continuousListeningAllowed(100, false)).toBe(false);
  });
  it("never reports a scheduled Android notification without native confirmation", async () => {
    const services = createPrototypeServices();
    services.reminders.put(reminder);
    expect(await services.reminders.schedule(reminder)).toEqual({
      ok: false,
      reason: "Android notifications are not connected. No notification was scheduled.",
    });
    expect(services.reminders.list()[0]?.nativeAlarmId).toBeNull();
    expect(services.reminders.persistent).toBe(false);
  });
  it("never pretends to record voice, run AI or execute phone actions", async () => {
    const services = createPrototypeServices();
    expect((await services.voice.start()).ok).toBe(false);
    expect((await services.ai.generate("hello")).ok).toBe(false);
    expect((await services.android.execute("Open WhatsApp")).ok).toBe(false);
  });
  it("does not request permissions during setup", () => {
    expect(createPrototypeServices().permissions.status("Microphone")).toBe("not-connected");
  });
  it("requires a valid reviewed date and time", () => {
    expect(reminderDate("", "20:00")).toBeNull();
    expect(reminderDate("2026-12-01", "")).toBeNull();
    const result = reminderDate("2026-12-01", "20:00");
    expect(result).not.toBeNull();
    if (result) expect(new Date(result).getHours()).toBe(20);
  });
  it("separates upcoming, overdue and completed reminders", () => {
    const now = Date.parse("2026-12-01T19:00:00Z");
    expect(reminderFilter(reminder, "Upcoming", now)).toBe(true);
    expect(reminderFilter(reminder, "Overdue", now)).toBe(false);
    expect(reminderFilter({ ...reminder, completed: true }, "Upcoming", now)).toBe(false);
    expect(reminderFilter({ ...reminder, completed: true }, "Completed", now)).toBe(true);
  });
});
