import { useState } from "react";
import {
  Bell,
  Plus,
  Pencil,
  Trash2,
  Check,
  RotateCcw,
  CalendarDays,
  ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { EmptyState, Heading, SessionNotice, dateLabel } from "@/components/puchuuu/shared";
import { reminderDate, reminderFilter } from "@/services/prototype";
import { usePrototype } from "@/services/store";
import type { Reminder } from "@/types/puchuuu";
export function ReminderEditor({ initial, onClose }: { initial?: Reminder; onClose: () => void }) {
  const { putReminder, log } = usePrototype();
  const localDate = initial ? new Date(initial.scheduledAt) : null;
  const dateString = localDate
    ? `${localDate.getFullYear()}-${String(localDate.getMonth() + 1).padStart(2, "0")}-${String(localDate.getDate()).padStart(2, "0")}`
    : "";
  const timeString = localDate
    ? `${String(localDate.getHours()).padStart(2, "0")}:${String(localDate.getMinutes()).padStart(2, "0")}`
    : "";
  const [title, setTitle] = useState(initial?.title || "");
  const [description, setDescription] = useState(initial?.description || "");
  const [date, setDate] = useState(dateString);
  const [time, setTime] = useState(timeString);
  const [recurrence, setRecurrence] = useState<Reminder["recurrence"]>(
    initial?.recurrence || "None",
  );
  const [review, setReview] = useState(false);
  const [error, setError] = useState("");
  const scheduledAt = reminderDate(date, time);
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const save = () => {
    if (!scheduledAt || !title.trim()) return;
    const now = new Date().toISOString();
    putReminder({
      id: initial?.id || crypto.randomUUID(),
      title: title.trim(),
      description: description.trim(),
      scheduledAt,
      timezone,
      recurrence,
      completed: initial?.completed || false,
      notification: false,
      spoken: false,
      createdAt: initial?.createdAt || now,
      updatedAt: now,
      nativeAlarmId: null,
    });
    log(
      initial ? "Edit session reminder" : "Create session reminder",
      "Completed",
      "Session record saved. No Android notification or spoken reminder was scheduled.",
    );
    onClose();
  };
  return (
    <Dialog
      open
      onOpenChange={(value) => {
        if (!value) onClose();
      }}
    >
      <DialogContent className="dialog-content">
        <DialogTitle>
          {review ? "Review reminder" : initial ? "Edit reminder" : "A little nudge for later"}
        </DialogTitle>
        <DialogDescription data-description>
          Session-only reminder. Android notification scheduling is not connected.
        </DialogDescription>
        {review ? (
          <div className="dialog-form">
            <div className="review-block">
              <strong>{title}</strong>
              <p>{description}</p>
              <div className="mt-3 flex items-center gap-2">
                <CalendarDays className="size-4 text-primary" />
                {scheduledAt ? dateLabel(scheduledAt) : ""}
              </div>
              <p>
                {timezone} ·{" "}
                {recurrence === "None" ? "Does not repeat" : `Repeats ${recurrence.toLowerCase()}`}
              </p>
              <p className="mt-2">Notifications: off · Spoken reminder: off</p>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setReview(false)}>
                Back
              </Button>
              <Button onClick={save}>Save for this session</Button>
            </div>
          </div>
        ) : (
          <form
            className="dialog-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!scheduledAt) {
                setError("Choose a valid date and time.");
                return;
              }
              setError("");
              setReview(true);
            }}
          >
            <label className="field">
              Title
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="What would you like to do?"
                required
                maxLength={200}
              />
            </label>
            <label className="field">
              Description <span className="text-muted-foreground">(optional)</span>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={2000}
              />
            </label>
            <div className="form-grid">
              <label className="field">
                Date
                <Input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
              <label className="field">
                Time
                <Input
                  type="time"
                  required
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                />
              </label>
            </div>
            <label className="field">
              Repeat
              <select
                value={recurrence}
                onChange={(e) => {
                  const value = ["None", "Daily", "Weekly", "Monthly"].find(
                    (v) => v === e.target.value,
                  );
                  if (value) setRecurrence(value as Reminder["recurrence"]);
                }}
              >
                <option>None</option>
                <option>Daily</option>
                <option>Weekly</option>
                <option>Monthly</option>
              </select>
            </label>
            <div className="form-row">
              <span>Android notification</span>
              <Switch disabled checked={false} aria-label="Android notification not connected" />
            </div>
            <div className="form-row">
              <span>Spoken reminder</span>
              <Switch disabled checked={false} aria-label="Spoken reminder not connected" />
            </div>
            <p className="text-xs text-muted-foreground leading-6">
              Native notification and voice integrations are not connected. No permissions will be
              requested or reminders delivered.
            </p>
            {error && (
              <p role="alert" className="text-destructive">
                {error}
              </p>
            )}
            <Button type="submit">
              Review date & time
              <ArrowRight />
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
export function RemindersScreen() {
  const { reminders, putReminder, removeReminder, log } = usePrototype();
  const [filter, setFilter] = useState("Upcoming");
  const [editor, setEditor] = useState<Reminder | "new" | null>(null);
  const [deleting, setDeleting] = useState<Reminder | null>(null);
  const results = reminders
    .filter((r) => reminderFilter(r, filter, Date.now()))
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  return (
    <div className="content">
      <Heading
        title="Reminders"
        description="Make a little room for what’s next."
        action={
          <Button onClick={() => setEditor("new")}>
            <Plus />
            New reminder
          </Button>
        }
      />
      <SessionNotice />
      <div className="filters">
        {["Upcoming", "Overdue", "Completed"].map((f) => (
          <Button variant="filter" data-active={filter === f} key={f} onClick={() => setFilter(f)}>
            {f}
            <span className="text-xs">
              {reminders.filter((r) => reminderFilter(r, f, Date.now())).length}
            </span>
          </Button>
        ))}
      </div>
      {results.length ? (
        <div className="record-list">
          {results.map((r) => (
            <div className="record" key={r.id}>
              <div className="record-content">
                <h3 className={r.completed ? "line-through text-muted-foreground" : ""}>
                  {r.title}
                </h3>
                {r.description && <p>{r.description}</p>}
                <div className="record-meta">
                  <CalendarDays className="size-3" />
                  <span>{dateLabel(r.scheduledAt)}</span>
                  <span>· {r.timezone}</span>
                  <span>· {r.recurrence}</span>
                  <span className="text-primary">Session only · Not scheduled</span>
                </div>
              </div>
              <div className="record-actions">
                <Button
                  variant="ghost"
                  size="icon"
                  title={r.completed ? "Mark upcoming" : "Complete reminder"}
                  aria-label={r.completed ? "Mark upcoming" : "Complete reminder"}
                  onClick={() => {
                    putReminder({
                      ...r,
                      completed: !r.completed,
                      updatedAt: new Date().toISOString(),
                    });
                    log(
                      "Update session reminder status",
                      "Completed",
                      `Session record marked ${r.completed ? "incomplete" : "complete"}.`,
                    );
                  }}
                >
                  {r.completed ? <RotateCcw /> : <Check />}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Edit reminder"
                  title="Edit reminder"
                  onClick={() => setEditor(r)}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Delete reminder"
                  title="Delete reminder"
                  onClick={() => setDeleting(r)}
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Bell}
          title={
            filter === "Upcoming"
              ? "Nothing on the horizon"
              : filter === "Overdue"
                ? "No overdue reminders"
                : "No completed reminders"
          }
          description={
            filter === "Upcoming"
              ? "Your upcoming reminders will appear here. Add one when you have something in mind."
              : "Reminder records in this session will appear here."
          }
          action={
            filter === "Upcoming" ? (
              <Button variant="outline" onClick={() => setEditor("new")}>
                <Plus />
                Create a reminder
              </Button>
            ) : undefined
          }
        />
      )}
      {editor && (
        <ReminderEditor
          {...(editor !== "new" ? { initial: editor } : {})}
          onClose={() => setEditor(null)}
        />
      )}
      <Dialog
        open={Boolean(deleting)}
        onOpenChange={(value) => {
          if (!value) setDeleting(null);
        }}
      >
        <DialogContent className="dialog-content">
          <DialogTitle>Delete this reminder?</DialogTitle>
          <DialogDescription data-description>
            The session record will be removed. No Android alarm is connected.
          </DialogDescription>
          <Button
            variant="destructive"
            onClick={() => {
              if (deleting) removeReminder(deleting.id);
              setDeleting(null);
            }}
          >
            <Trash2 />
            Delete reminder
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
