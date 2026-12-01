import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  ArrowUp,
  Bookmark,
  Bell,
  Timer,
  MessageSquare,
  Smartphone,
  ShieldCheck,
  Cpu,
  RotateCcw,
  WifiOff,
} from "lucide-react";

import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { usePrototype } from "@/services/store";

import {
  explicitMemoryContent,
  reminderFilter,
} from "@/services/prototype";

import {
  listenToWakeWord,
} from "@/services/native-voice";

import { OnboardingDialog } from "@/features/settings/onboarding";
import { MemoryEditor } from "@/features/memories/memories";

import {
  SectionLink,
  dateLabel,
  Heading,
  SessionNotice,
} from "@/components/puchuuu/shared";

import type { AssistantState } from "@/types/puchuuu";

export function AssistantHUD({
  onActivate,
}: {
  onActivate: () => void;
}) {
  return (
    <div className="assistant-hud">
      <svg
        className="hud-art"
        viewBox="0 0 280 280"
        aria-hidden="true"
      >
        <circle className="hud-faint" cx="140" cy="140" r="136" />
        <circle className="hud-ring" cx="140" cy="140" r="126" />
        <circle className="hud-ticks" cx="140" cy="140" r="118" />
        <circle className="hud-faint" cx="140" cy="140" r="102" />

        <g className="hud-orbit">
          <path
            className="hud-accent"
            d="M 23 94 A 126 126 0 0 1 70 35 M 205 248 A 126 126 0 0 0 260 179"
          />

          <circle cx="27" cy="85" r="3" fill="currentColor" />
          <circle cx="250" cy="202" r="2" fill="currentColor" />
        </g>

        <path
          className="hud-ring"
          d="M140 0v10M140 270v10M0 140h10M270 140h10"
        />
      </svg>

      <Button
        variant="voice"
        size="free"
        onClick={onActivate}
        aria-label="Talk to Puchuuu"
        title="Talk to Puchuuu"
      >
        <span className="hud-wave" aria-hidden="true">
          {Array.from({ length: 13 }, (_, i) => (
            <span key={i} />
          ))}
        </span>
      </Button>
    </div>
  );
}

const quickActions = [
  {
    title: "Set a reminder",
    icon: Bell,
    action: "Create a native reminder",
  },
  {
    title: "Start a timer",
    icon: Timer,
    action: "Start a native timer",
  },
  {
    title: "Send a message",
    icon: MessageSquare,
    action: "Prepare a phone message",
  },
  {
    title: "Open an app",
    icon: Smartphone,
    action: "Open an Android app",
  },
];

export function QuickActions({
  extended = false,
}: {
  extended?: boolean;
}) {
  const { services, setNotice, log } = usePrototype();

  const execute = async (action: string) => {
    const result = await services.android.execute(action);

    if (!result.ok) {
      log(action, "Failed", result.reason);
      setNotice(result.reason);
    }
  };

  return (
    <div className="quick-actions">
      {quickActions.map(({ title, icon: Icon, action }) => (
        <Button
          key={title}
          variant="quick"
          size="free"
          onClick={() => {
            void execute(action);
          }}
        >
          <span className="quick-action-top">
            <Icon />
            <span className="demo-label">Not connected</span>
          </span>

          <span>{title}</span>

          {extended && (
            <span className="text-xs text-muted-foreground whitespace-normal text-left">
              Android integration required
            </span>
          )}
        </Button>
      ))}
    </div>
  );
}

export function QuickActionsScreen() {
  return (
    <div className="content">
      <Heading
        title="Quick actions"
        description="Your phone, a little more within reach."
      />

      <SessionNotice />

      <QuickActions extended />

      <p className="notice">
        These controls are integration placeholders. No app will open,
        timer start, or message be sent.
      </p>
    </div>
  );
}

export function AssistantScreen() {
  const {
    preferences,
    messages,
    addMessage,
    services,
    setNotice,
    memories,
    reminders,
    log,
    updateLog,
    setPreferences,
  } = usePrototype();

  const [text, setText] = useState("");
  const [state, setState] = useState<AssistantState>("Ready");
  const [offline, setOffline] = useState(false);

  const [proposed, setProposed] = useState<{
    content: string;
    logId: string;
  } | null>(null);

  // Keep the latest voice handler available to native wake-word events.
  const voiceHandlerRef = useRef<(() => Promise<void>) | null>(null);

  const wakeListenerCleanupRef =
    useRef<(() => Promise<void>) | null>(null);

  // Network status.
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);

    update();

    window.addEventListener("online", update);
    window.addEventListener("offline", update);

    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  // Send text to the existing local AI provider.
  const send = async (
    overrideInput?: string,
    speakResponse = false,
  ) => {
    const input = (overrideInput ?? text).trim();

    if (!input || state === "Processing") return;

    if (overrideInput === undefined) {
      setText("");
    }

    addMessage("user", input);

    const memory = explicitMemoryContent(input);

    if (memory) {
      const logId = log(
        "Save a memory from voice or text",
        "Awaiting confirmation",
        "Waiting for an explicit session-only save.",
      );

      setProposed({
        content: memory,
        logId,
      });

      setState("Ready");
      return;
    }

    if (
      /^(remember this|save this|keep this in memory)\b/i.test(input)
    ) {
      addMessage(
        "system",
        "What would you like to remember? Say or type “remember this” followed by the information, then review the session-only save.",
      );

      setState("Ready");
      return;
    }

    const name = input.match(
      /^call me\s+(.+?)(\s+today)?[.!]?$/i,
    );

    if (name?.[1]) {
      const address = name[1].trim();

      if (name[2]) {
        setPreferences((v) => ({
          ...v,
          temporaryName: address,
        }));
      } else {
        setPreferences((v) => ({
          ...v,
          name: address,
        }));
      }

      addMessage(
        "system",
        `Form of address updated for this session${name[2] ? " temporarily" : ""}. Permanent preference storage is not connected.`,
      );

      setState("Ready");
      return;
    }

    setState("Processing");

    try {
      const result = await services.ai.generate(input);

      if (!result.ok) {
        addMessage("system", result.reason);
        setState("Error");
        return;
      }

      addMessage("assistant", result.value);

      // Speak the response when triggered by voice.
      if (speakResponse) {
        const spoken = await services.speech.speak(
          result.value,
        );

        if (!spoken.ok) {
          setNotice(
            `Response generated successfully, but speech output failed: ${spoken.reason}`,
          );
        }
      }

      setState("Ready");
    } catch (error) {
      const reason =
        error instanceof Error
          ? error.message
          : "An unexpected local AI error occurred.";

      addMessage("system", reason);
      setState("Error");
    }
  };

  // Existing push-to-talk functionality.
  const voice = async () => {
    if (
      state === "Listening" ||
      state === "Processing"
    ) {
      return;
    }

    setNotice("");
    setState("Listening");

    try {
      const result = await services.voice.start();

      if (!result.ok) {
        setNotice(result.reason);
        setState("Ready");
        return;
      }

      await send(result.value, true);
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Voice recognition failed.",
      );

      setState("Ready");
    }
  };

  // Keep the current voice function available to the native listener.
  useEffect(() => {
    voiceHandlerRef.current = voice;

    return () => {
      voiceHandlerRef.current = null;
    };
  });

  // Connect native wake-word events.
  useEffect(() => {
    let mounted = true;

    const connectWakeWord = async () => {
      try {
        const cleanup = await listenToWakeWord(
          () => {
            if (!mounted) return;

            setNotice("Puchuuu detected. Listening for your command.");

            const handler = voiceHandlerRef.current;

            if (handler) {
              void handler();
            }
          },

          (message) => {
            if (mounted) {
              setNotice(message);
            }
          },
        );

        if (mounted) {
          wakeListenerCleanupRef.current = cleanup;
        } else {
          await cleanup();
        }
      } catch (error) {
        if (mounted) {
          setNotice(
            error instanceof Error
              ? error.message
              : "Could not connect the wake-word listener.",
          );
        }
      }
    };

    void connectWakeWord();

    return () => {
      mounted = false;

      const cleanup = wakeListenerCleanupRef.current;

      wakeListenerCleanupRef.current = null;

      if (cleanup) {
        void cleanup();
      }
    };
  }, [setNotice]);

  const recent = memories.slice(-2).reverse();

  const upcoming = reminders
    .filter((r) =>
      reminderFilter(r, "Upcoming", Date.now()),
    )
    .sort((a, b) =>
      a.scheduledAt.localeCompare(b.scheduledAt),
    )
    .slice(0, 2);

  const visibleState = offline ? "Offline" : state;

  return (
    <div className="content">
      <div className="home-intro">
        <div>
          <h1>
            {preferences.temporaryName || preferences.name
              ? `Hello, ${preferences.temporaryName || preferences.name}.`
              : "Good to have you here."}
          </h1>

          <p>
            A quiet space for your day, and what matters to you.
          </p>
        </div>

        <span className="eyebrow text-right">
          YOUR PERSONAL COMPANION
          <br />
          <span className="text-subtle">
            LOCAL AI ASSISTANT
          </span>
        </span>
      </div>

      <section
        className="home-stage"
        aria-label="Assistant voice control"
      >
        <AssistantHUD
          onActivate={() => {
            void voice();
          }}
        />

        <div className="ready-label">
          <span className="status-dot" />
          {visibleState}
          <span className="text-subtle">
            {" "} / ON-DEVICE AI
          </span>
        </div>

        <h2>
          {state === "Listening"
            ? "I'm listening..."
            : state === "Processing"
              ? "Thinking..."
              : visibleState === "Error"
                ? "Something went wrong."
                : visibleState === "Offline"
                  ? "Your space, even offline."
                  : "Ready when you are."}
        </h2>

        <p className="stage-subtitle">
          {state === "Listening"
            ? "Speak clearly. Puchuuu is listening for your command."
            : state === "Processing"
              ? "Your local AI is preparing a response."
              : "Tap the microphone to talk, or type a message."}
        </p>

        {state === "Error" && (
          <Button
            variant="ghost"
            className="mt-2"
            onClick={() => setState("Ready")}
          >
            <RotateCcw />
            Reset assistant state
          </Button>
        )}
      </section>

      {messages.length > 0 && (
        <div className="message-list" aria-live="polite">
          {messages.map((m) => (
            <div
              className="message"
              data-role={m.role}
              key={m.id}
            >
              <div className="message-label">
                {m.role === "user"
                  ? "You"
                  : m.role === "assistant"
                    ? "PUCHUUU"
                    : "System status"}
              </div>

              {m.content}
            </div>
          ))}
        </div>
      )}

      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <MessageSquare />

        <Input
          aria-label="Message PUCHUUU"
          placeholder="What’s on your mind?"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={5000}
        />

        <Button
          variant="ghost"
          size="icon"
          aria-label="Voice input from composer"
          title="Talk to Puchuuu"
          onClick={() => {
            void voice();
          }}
          type="button"
          disabled={
            state === "Listening" ||
            state === "Processing"
          }
        >
          <AudioLines className="text-muted-foreground" />
        </Button>

        <Button
          size="icon"
          type="submit"
          disabled={
            !text.trim() ||
            state === "Processing" ||
            state === "Listening"
          }
          aria-label="Send message"
          title="Send message"
        >
          <ArrowUp />
        </Button>
      </form>

      <div className="composer-footer">
        <span>
          <ShieldCheck className="size-3" />
          Nothing sent to the cloud.
        </span>

        <span>
          Private · On-device generation
        </span>
      </div>

      <section className="home-section">
        <div className="section-heading">
          <h2>Quick actions</h2>
          <SectionLink to="/quick-actions">
            View all
          </SectionLink>
        </div>

        <QuickActions />
      </section>

      <div className="home-lower">
        <section>
          <div className="section-heading">
            <h2>
              <Bookmark />
              Recent memories
            </h2>

            <SectionLink to="/memories">
              View all
            </SectionLink>
          </div>

          {recent.length ? (
            recent.map((m) => (
              <Link
                to="/memories"
                key={m.id}
                className="home-empty"
              >
                <div className="empty-icon">
                  <Bookmark />
                </div>

                <div className="min-w-0">
                  <strong className="break-words">
                    {m.content}
                  </strong>

                  <p>
                    {m.category} · Session only
                  </p>
                </div>
              </Link>
            ))
          ) : (
            <div className="home-empty">
              <div className="empty-icon">
                <Bookmark />
              </div>

              <div>
                <strong>Nothing saved yet.</strong>
                <p>
                  Say “remember this” to keep something.
                </p>
              </div>
            </div>
          )}
        </section>

        <section>
          <div className="section-heading">
            <h2>
              <Bell />
              Upcoming reminders
            </h2>

            <SectionLink to="/reminders">
              View all
            </SectionLink>
          </div>

          {upcoming.length ? (
            upcoming.map((r) => (
              <Link
                to="/reminders"
                className="home-empty"
                key={r.id}
              >
                <div className="empty-icon">
                  <Bell />
                </div>

                <div className="min-w-0">
                  <strong className="break-words">
                    {r.title}
                  </strong>

                  <p>
                    {dateLabel(r.scheduledAt)} · Not scheduled
                  </p>
                </div>
              </Link>
            ))
          ) : (
            <div className="home-empty">
              <div className="empty-icon">
                <Bell />
              </div>

              <div>
                <strong>
                  Your next moment is open.
                </strong>

                <p>
                  No upcoming reminders in this session.
                </p>
              </div>
            </div>
          )}
        </section>
      </div>

      <footer className="local-status">
        <span>
          {offline ? <WifiOff /> : <Cpu />}
          Local AI assistant
        </span>

        <SectionLink to="/models">
          Model manager
        </SectionLink>
      </footer>

      {proposed !== null && (
        <MemoryEditor
          key={proposed.logId}
          open
          proposed={proposed.content}
          onClose={(saved) => {
            updateLog(
              proposed.logId,
              saved ? "Completed" : "Cancelled",
              saved
                ? "Explicitly confirmed session memory saved. Permanent storage is not connected."
                : "Save cancelled. No memory was created.",
            );

            setProposed(null);
          }}
        />
      )}

      <OnboardingDialog />
    </div>
  );
}
