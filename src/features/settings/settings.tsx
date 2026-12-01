import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  Download,
  Trash2,
  Cpu,
  ArrowUpRight,
  ShieldCheck,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

import {
  Heading,
  SessionNotice,
} from "@/components/puchuuu/shared";

import { usePrototype } from "@/services/store";

import {
  getNativeVoiceStatus,
  requestMicrophonePermission,
  startWakeWord,
  stopWakeWord,
} from "@/services/native-voice";

import type { Preferences } from "@/types/puchuuu";

const WAKE_WORD_KEY = "puchuuu:wake-word-enabled:v1";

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

type NativeStatus = {
  connected: boolean;
  microphoneGranted: boolean;
  onDeviceRecognitionAvailable: boolean;
  speechOutputReady: boolean;
  wakeWordSupported: boolean;
};

const unavailableStatus: NativeStatus = {
  connected: false,
  microphoneGranted: false,
  onDeviceRecognitionAvailable: false,
  speechOutputReady: false,
  wakeWordSupported: false,
};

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

  const [deletion, setDeletion] = useState<
    "memories" | "conversation" | "all" | null
  >(null);

  const [nativeStatus, setNativeStatus] =
    useState<NativeStatus>(unavailableStatus);

  const [wakeEnabled, setWakeEnabled] = useState(
    () =>
      typeof window !== "undefined" &&
      window.localStorage.getItem(WAKE_WORD_KEY) === "true",
  );

  const [busy, setBusy] = useState(false);

  const update = <K extends keyof Preferences>(
    key: K,
    value: Preferences[K],
  ) => {
    setPreferences((p) => ({
      ...p,
      [key]: value,
    }));
  };

  const refreshNativeStatus = async () => {
    try {
      const status = await getNativeVoiceStatus();
      setNativeStatus(status);
    } catch (error) {
      setNativeStatus(unavailableStatus);

      setNotice(
        error instanceof Error
          ? error.message
          : "Could not read Android voice status.",
      );
    }
  };

  useEffect(() => {
    void refreshNativeStatus();
  }, []);

  const enableMicrophone = async () => {
    setBusy(true);

    try {
      const granted = await requestMicrophonePermission();

      await refreshNativeStatus();

      setNotice(
        granted
          ? "Microphone permission granted."
          : "Microphone permission was not granted. Check Android app permissions.",
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Microphone permission request failed.",
      );
    } finally {
      setBusy(false);
    }
  };

  const toggleWakeWord = async (enabled: boolean) => {
    setBusy(true);

    try {
      if (enabled) {
        const granted = await requestMicrophonePermission();

        if (!granted) {
          throw new Error(
            "Microphone permission is required for wake-word listening.",
          );
        }

        await startWakeWord();

        setWakeEnabled(true);

        window.localStorage.setItem(
          WAKE_WORD_KEY,
          "true",
        );

        setNotice(
          "Wake-word service started. Say Puchuuu. Use the persistent notification to stop listening.",
        );
      } else {
        await stopWakeWord();

        setWakeEnabled(false);

        window.localStorage.setItem(
          WAKE_WORD_KEY,
          "false",
        );

        setNotice("Wake-word listening stopped.");
      }

      await refreshNativeStatus();
    } catch (error) {
      setWakeEnabled(false);

      window.localStorage.setItem(
        WAKE_WORD_KEY,
        "false",
      );

      setNotice(
        error instanceof Error
          ? error.message
          : "Could not change wake-word listening.",
      );
    } finally {
      setBusy(false);
    }
  };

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
      {
        type: "application/json",
      },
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

      <Heading
        title="Settings"
        description="Personal, on your terms."
      />

      <SessionNotice />

      {/* ABOUT YOU */}

      <section className="settings-section">

        <h2>About you</h2>

        <Row
          title="Preferred name"
          description="Or type Call me ... in the assistant."
        >
          <Input
            aria-label="Preferred name"
            value={preferences.name}
            onChange={(e) =>
              update("name", e.target.value)
            }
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
            onChange={(e) =>
              update("temporaryName", e.target.value)
            }
            placeholder="Optional"
            maxLength={80}
          />
        </Row>

        <Row title="Language">

          <select
            className="settings-select"
            aria-label="Language preference"
            value={preferences.language}
            onChange={(e) =>
              update("language", e.target.value)
            }
          >
            {[
              "English",
              "Telugu",
              "Tanglish",
              "Mixed / automatic",
            ].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>

        </Row>

        <Row
          title="Conversation tone"
          description="Preference for assistant responses."
        >

          <select
            className="settings-select"
            aria-label="Conversation tone"
            value={preferences.tone}
            onChange={(e) =>
              update("tone", e.target.value)
            }
          >
            {[
              "Adaptive",
              "Friendly",
              "Professional",
            ].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>

        </Row>

      </section>

      {/* GREETINGS */}

      <section className="settings-section">

        <h2>Greetings & quiet hours</h2>

        <Row
          title="Personal greetings"
          description="Scheduled greetings are not connected."
        >
          <Switch
            aria-label="Personal greetings"
            checked={preferences.greetings}
            onCheckedChange={(v) =>
              update("greetings", v)
            }
          />
        </Row>

        <Row title="Greeting frequency">

          <select
            className="settings-select"
            aria-label="Greeting frequency"
            value={preferences.greetingFrequency}
            onChange={(e) =>
              update("greetingFrequency", e.target.value)
            }
          >
            <option>Once per time period</option>
            <option>Once a day</option>
            <option>On opening the app</option>
          </select>

        </Row>

        {(
          [
            "morning",
            "afternoon",
            "evening",
            "night",
          ] as const
        ).map((period) => (

          <Row
            key={period}
            title={
              `${period[0].toUpperCase()}${period.slice(1)} greeting`
            }
          >

            <Input
              aria-label={`${period} greeting`}
              placeholder="Optional greeting"
              value={preferences[period]}
              onChange={(e) =>
                update(period, e.target.value)
              }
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
              onChange={(e) =>
                update("quietStart", e.target.value)
              }
            />

            <Input
              type="time"
              aria-label="Quiet hours end"
              value={preferences.quietEnd}
              onChange={(e) =>
                update("quietEnd", e.target.value)
              }
            />

          </div>

        </Row>

      </section>

      {/* VOICE */}

      <section className="settings-section">

        <h2>Voice & battery</h2>

        <Row
          title="Voice input"
          description={
            !nativeStatus.connected
              ? "Native voice plugin is unavailable in this APK."
              : nativeStatus.onDeviceRecognitionAvailable
                ? "Native on-device speech recognition is available."
                : "Plugin connected, but Android on-device speech recognition is unavailable."
          }
        >

          <Button
            variant="outline"
            size="sm"
            disabled={
              busy || !nativeStatus.connected
            }
            onClick={() =>
              void enableMicrophone()
            }
          >
            {nativeStatus.microphoneGranted
              ? "Microphone ready"
              : busy
                ? "Please wait…"
                : "Enable microphone"}
          </Button>

        </Row>

        <Row
          title="Spoken responses"
          description={
            nativeStatus.connected
              ? "Android text-to-speech is available when initialized."
              : "Native speech plugin is unavailable."
          }
        >

          <Switch
            aria-label="Spoken responses"
            checked={preferences.voiceOutput}
            disabled={!nativeStatus.connected}
            onCheckedChange={(v) =>
              update("voiceOutput", v)
            }
          />

        </Row>

        <Row
          title="Puchuuu wake-word"
          description={
            nativeStatus.wakeWordSupported
              ? "Uses the Sherpa-ONNX Android foreground microphone service."
              : "Wake-word native plugin is unavailable in this APK."
          }
        >

          <Switch
            aria-label="Puchuuu wake-word"
            checked={wakeEnabled}
            disabled={
              busy || !nativeStatus.wakeWordSupported
            }
            onCheckedChange={(v) =>
              void toggleWakeWord(v)
            }
          />

        </Row>

        <Row
          title="Charging-only listening"
          description="Not implemented yet; wake-word listening runs whenever enabled."
        >

          <Switch
            aria-label="Charging-only listening"
            disabled
            checked={false}
          />

        </Row>

        <Row
          title="Low-battery policy"
          description="Automatic battery-aware shutdown is not implemented yet."
        >
          <span className="font-mono text-primary text-sm shrink-0">
            20%
          </span>
        </Row>

      </section>

      {/* LOCAL AI */}

      <section className="settings-section">

        <h2>Local AI & storage</h2>

        <Row
          title="Local model"
          description="Manage the installed on-device model."
        >

          <Button
            variant="outline"
            size="sm"
            asChild
          >
            <Link to="/models">
              <Cpu />
              Manage
              <ArrowUpRight />
            </Link>
          </Button>

        </Row>

        <Row
          title="Model storage"
          description="Check Model Manager for installed model size."
        >
          <span className="text-muted-foreground text-xs shrink-0">
            See Model Manager
          </span>
        </Row>

        <Row
          title="Total storage target"
          description="Includes the app, model and local data."
        >
          <span className="font-mono text-sm shrink-0">
            1–2 GB
          </span>
        </Row>

      </section>

      {/* PERMISSIONS */}

      <section className="settings-section">

        <h2>Permissions</h2>

        <Row
          title="Microphone"
          description="Required for push-to-talk and wake-word listening."
        >

          <span className="prototype-tag shrink-0">
            {nativeStatus.microphoneGranted
              ? "Granted"
              : nativeStatus.connected
                ? "Not granted"
                : "Unavailable"}
          </span>

        </Row>

        <Row
          title="Notifications"
          description="The wake-word foreground service displays a persistent notification when active."
        >
          <span className="prototype-tag shrink-0">
            Android managed
          </span>
        </Row>

        <Row
          title="Contacts"
          description="Requested only for a supported contact action."
        >
          <span className="prototype-tag shrink-0">
            Not requested
          </span>
        </Row>

        <Row
          title="Files"
          description="Requested only when you choose to access files."
        >
          <span className="prototype-tag shrink-0">
            Not requested
          </span>
        </Row>

        <div className="notice">

          <ShieldCheck className="inline size-3 mr-2" />

          Microphone access is requested only when you enable voice input or wake-word listening.

        </div>

      </section>

      {/* PRIVACY */}

      <section className="settings-section">

        <h2>Privacy & your data</h2>

        <Row
          title="Export session data"
          description="Download the current session as a JSON file."
        >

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

        <Row
          title="Delete memories"
          description="Keeps conversation history separate."
        >

          <Button
            variant="ghost"
            size="icon"
            aria-label="Delete all memories"
            title="Delete all memories"
            onClick={() =>
              setDeletion("memories")
            }
          >
            <Trash2 />
          </Button>

        </Row>

        <Row
          title="Clear conversation"
          description="Does not delete saved session memories."
        >

          <Button
            variant="ghost"
            size="icon"
            aria-label="Clear conversation"
            title="Clear conversation"
            onClick={() =>
              setDeletion("conversation")
            }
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
            onClick={() =>
              setDeletion("all")
            }
          >
            <Trash2 className="text-destructive" />
          </Button>

        </Row>

      </section>

      {/* DELETE CONFIRMATION */}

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

            <Button
              variant="ghost"
              onClick={() => setDeletion(null)}
            >
              Cancel
            </Button>

            <Button
              variant="destructive"
              onClick={() => {

                if (deletion === "memories") {
                  clearMemories();
                } else if (deletion === "conversation") {
                  clearConversation();
                } else if (deletion === "all") {
                  deleteAll();
                }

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
