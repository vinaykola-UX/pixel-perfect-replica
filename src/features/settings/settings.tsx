import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Download, Trash2, Cpu, ArrowUpRight, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Heading, SessionNotice } from "@/components/puchuuu/shared";
import { usePrototype } from "@/services/store";
import type { Preferences } from "@/types/puchuuu";
function Row({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="settings-row">
      <div className="min-w-0">
        <strong>{title}</strong>
        {description && <p>{description}</p>}
      </div>
      {children}
    </div>
  );
}
export function SettingsScreen() {
  const {
    preferences,
    setPreferences,
    memories,
    reminders,
    messages,
    activity,
    clearMemories,
    clearConversation,
    deleteAll,
    setNotice,
  } = usePrototype();
  const [deletion, setDeletion] = useState<"memories" | "conversation" | "all" | null>(null);
  const update = <K extends keyof Preferences>(key: K, value: Preferences[K]) =>
    setPreferences((p) => ({ ...p, [key]: value }));
  const exportData = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            prototype: true,
            persistence: "session-only",
            exportedAt: new Date().toISOString(),
            memories,
            reminders,
            messages,
            activity,
            preferences,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "puchuuu-session-export.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="content">
      <Heading title="Settings" description="Personal, on your terms." />
      <SessionNotice />
      <section className="settings-section">
        <h2>About you</h2>
        <Row title="Preferred name" description="Or type “Call me ...” in the assistant.">
          <Input
            aria-label="Preferred name"
            value={preferences.name}
            onChange={(e) => update("name", e.target.value)}
            placeholder="Name or nickname"
            maxLength={80}
          />
        </Row>
        <Row
          title="Temporary form of address"
          description="Used instead of your preferred name in this session."
        >
          <Input
            aria-label="Temporary form of address"
            value={preferences.temporaryName}
            onChange={(e) => update("temporaryName", e.target.value)}
            placeholder="Optional"
            maxLength={80}
          />
        </Row>
        <Row title="Language">
          <select
            className="settings-select"
            aria-label="Language preference"
            value={preferences.language}
            onChange={(e) => update("language", e.target.value)}
          >
            {["English", "Telugu", "Tanglish", "Mixed / automatic"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </Row>
        <Row title="Conversation tone" description="Preference only; local AI is not connected.">
          <select
            className="settings-select"
            aria-label="Conversation tone"
            value={preferences.tone}
            onChange={(e) => update("tone", e.target.value)}
          >
            {["Adaptive", "Friendly", "Professional"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </Row>
      </section>
      <section className="settings-section">
        <h2>Greetings & quiet hours</h2>
        <Row
          title="Personal greetings"
          description="Preference only. Scheduled greetings are not connected."
        >
          <Switch
            aria-label="Personal greetings"
            checked={preferences.greetings}
            onCheckedChange={(v) => update("greetings", v)}
          />
        </Row>
        <Row title="Greeting frequency">
          <select
            className="settings-select"
            aria-label="Greeting frequency"
            value={preferences.greetingFrequency}
            onChange={(e) => update("greetingFrequency", e.target.value)}
          >
            <option>Once per time period</option>
            <option>Once a day</option>
            <option>On opening the app</option>
          </select>
        </Row>
        {(["morning", "afternoon", "evening", "night"] as const).map((period) => (
          <Row key={period} title={`${period[0]?.toUpperCase()}${period.slice(1)} greeting`}>
            <Input
              aria-label={`${period} greeting`}
              placeholder="Optional greeting"
              value={preferences[period]}
              onChange={(e) => update(period, e.target.value)}
              maxLength={200}
            />
          </Row>
        ))}
        <Row
          title="Quiet hours"
          description="Local-time preference. Native scheduling not connected."
        >
          <div className="settings-times">
            <Input
              type="time"
              aria-label="Quiet hours start"
              value={preferences.quietStart}
              onChange={(e) => update("quietStart", e.target.value)}
            />
            <Input
              type="time"
              aria-label="Quiet hours end"
              value={preferences.quietEnd}
              onChange={(e) => update("quietEnd", e.target.value)}
            />
          </div>
        </Row>
      </section>
      <section className="settings-section">
        <h2>Voice & battery</h2>
        <Row title="Voice input" description="Push-to-talk · Voice integration not connected yet.">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setNotice(
                "Voice integration not connected yet. No microphone permission has been requested.",
              )
            }
          >
            Not connected
          </Button>
        </Row>
        <Row title="Spoken responses" description="Speech output is not connected.">
          <Switch aria-label="Spoken responses not connected" disabled checked={false} />
        </Row>
        <Row
          title="“Hey Puchuuu” wake-word"
          description="Experimental — native integration not connected."
        >
          <Switch aria-label="Wake-word not connected" disabled checked={false} />
        </Row>
        <Row
          title="Charging-only listening"
          description="Disabled until native listening is implemented."
        >
          <Switch aria-label="Charging-only listening not connected" disabled checked={false} />
        </Row>
        <Row
          title="Low-battery policy"
          description="Optional continuous listening will stop below 20%. No background listening is active."
        >
          <span className="font-mono text-primary text-sm shrink-0">20%</span>
        </Row>
      </section>
      <section className="settings-section">
        <h2>Local AI & storage</h2>
        <Row title="Local model" description="Not installed · No model integrated.">
          <Button variant="outline" size="sm" asChild>
            <Link to="/models">
              <Cpu />
              Manage
              <ArrowUpRight />
            </Link>
          </Button>
        </Row>
        <Row
          title="Model storage"
          description="Size is not known until a compatible model is selected."
        >
          <span className="text-muted-foreground text-xs shrink-0">Not available</span>
        </Row>
        <Row title="Total storage target" description="Includes the app, model and local data.">
          <span className="font-mono text-sm shrink-0">1–2 GB</span>
        </Row>
      </section>
      <section className="settings-section">
        <h2>Permissions</h2>
        {["Microphone", "Notifications", "Contacts", "Files"].map((permission) => (
          <Row
            key={permission}
            title={permission}
            description={
              permission === "Microphone"
                ? "Requested only when voice input is enabled."
                : permission === "Notifications"
                  ? "Requested only when notification reminders are enabled."
                  : permission === "Contacts"
                    ? "Requested only for a supported contact action."
                    : "Requested only when you choose to access files."
            }
          >
            <span className="prototype-tag shrink-0">Not connected</span>
          </Row>
        ))}
        <div className="notice">
          <ShieldCheck className="inline size-3 mr-2" />
          No permissions have been requested. If a permission is denied after native integration,
          that feature will remain off and text input will stay available.
        </div>
      </section>
      <section className="settings-section">
        <h2>Privacy & your data</h2>
        <Row title="Export session data" description="Download the current session as a JSON file.">
          <Button
            variant="outline"
            size="icon"
            aria-label="Export session data"
            title="Export session data"
            onClick={exportData}
          >
            <Download />
          </Button>
        </Row>
        <Row title="Delete memories" description="Keeps conversation history separate.">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Delete all memories"
            title="Delete all memories"
            onClick={() => setDeletion("memories")}
          >
            <Trash2 />
          </Button>
        </Row>
        <Row title="Clear conversation" description="Does not delete saved session memories.">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Clear conversation"
            title="Clear conversation"
            onClick={() => setDeletion("conversation")}
          >
            <Trash2 />
          </Button>
        </Row>
        <Row
          title="Delete all session data"
          description="Removes memories, reminders, history and preferences."
        >
          <Button
            variant="ghost"
            size="icon"
            aria-label="Delete all session data"
            title="Delete all session data"
            onClick={() => setDeletion("all")}
          >
            <Trash2 className="text-destructive" />
          </Button>
        </Row>
      </section>
      <Dialog
        open={Boolean(deletion)}
        onOpenChange={(open) => {
          if (!open) setDeletion(null);
        }}
      >
        <DialogContent className="dialog-content">
          <DialogTitle>
            {deletion === "memories"
              ? "Delete all memories?"
              : deletion === "conversation"
                ? "Clear this conversation?"
                : "Delete all session data?"}
          </DialogTitle>
          <DialogDescription data-description>
            This cannot be undone. Only the current prototype session is affected.
          </DialogDescription>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeletion(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (deletion === "memories") clearMemories();
                else if (deletion === "conversation") clearConversation();
                else if (deletion === "all") deleteAll();
                setDeletion(null);
              }}
            >
              <Trash2 />
              Confirm deletion
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
