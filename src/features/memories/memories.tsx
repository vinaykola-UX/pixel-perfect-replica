import { useState } from "react";
import { Bookmark, Search, Plus, Pin, Pencil, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { EmptyState, Heading, SessionNotice, dateLabel } from "@/components/puchuuu/shared";
import { categories, type Category, type Memory } from "@/types/puchuuu";
import { usePrototype } from "@/services/store";
export function MemoryEditor({
  open,
  onClose,
  initial,
  proposed = "",
}: {
  open: boolean;
  onClose: (saved?: boolean) => void;
  initial?: Memory;
  proposed?: string;
}) {
  const { putMemory, log } = usePrototype();
  const [content, setContent] = useState(initial?.content || proposed);
  const [category, setCategory] = useState<Category>(initial?.category || "Other");
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) onClose();
      }}
    >
      <DialogContent className="dialog-content">
        <DialogTitle>{initial ? "Edit memory" : "Save a memory"}</DialogTitle>
        <DialogDescription data-description>
          Only what you choose to remember. This record will exist in this session, not in permanent
          storage.
        </DialogDescription>
        <form
          className="dialog-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!content.trim()) return;
            const now = new Date().toISOString();
            const item: Memory = {
              id: initial?.id || crypto.randomUUID(),
              content: content.trim(),
              category,
              source: "explicit",
              createdAt: initial?.createdAt || now,
              updatedAt: now,
              pinned: initial?.pinned || false,
              relatedIds: initial?.relatedIds || [],
            };
            putMemory(item);
            if (!proposed)
              log(
                initial ? "Edit session memory" : "Save session memory",
                "Completed",
                "Session record updated. Permanent storage is not connected.",
              );
            onClose(true);
          }}
        >
          <label className="field">
            What would you like to remember?
            <Textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              required
              maxLength={5000}
            />
          </label>
          <label className="field">
            Category
            <select
              value={category}
              onChange={(e) => {
                const selected = categories.find((c) => c === e.target.value);
                if (selected) setCategory(selected);
              }}
            >
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onClose(false)}>
              Cancel
            </Button>
            <Button type="submit">
              <Bookmark />
              {initial ? "Update session memory" : "Save for this session"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
export function MemoriesScreen() {
  const { memories, putMemory, removeMemory } = usePrototype();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [editor, setEditor] = useState<Memory | "new" | null>(null);
  const [detail, setDetail] = useState<Memory | null>(null);
  const [deleting, setDeleting] = useState<Memory | null>(null);
  const results = memories
    .filter(
      (m) =>
        (filter === "All" || m.category === filter) &&
        m.content.toLowerCase().includes(query.toLowerCase()),
    )
    .sort((a, b) => Number(b.pinned) - Number(a.pinned));
  return (
    <div className="content">
      <Heading
        title="Memories"
        description="The things you choose to keep close."
        action={
          <Button onClick={() => setEditor("new")}>
            <Plus />
            Save memory
          </Button>
        }
      />
      <SessionNotice />
      <div className="search-bar">
        <Search />
        <Input
          aria-label="Search memories"
          placeholder="Search your memories..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="filters">
        {["All", ...categories].map((c) => (
          <Button
            key={c}
            variant="filter"
            size="sm"
            data-active={filter === c}
            onClick={() => setFilter(c)}
          >
            {c}
            {c === "All" && memories.length > 0 ? ` · ${memories.length}` : ""}
          </Button>
        ))}
      </div>
      {results.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title={memories.length ? "No matching memories" : "A space for what matters"}
          description={
            memories.length
              ? "Try another search or category."
              : "Say “remember this” to save something."
          }
          action={
            <Button
              variant="outline"
              onClick={() => {
                if (memories.length) {
                  setQuery("");
                  setFilter("All");
                } else setEditor("new");
              }}
            >
              {memories.length ? <X /> : <Plus />}
              {memories.length ? "Clear filters" : "Save your first memory"}
            </Button>
          }
        />
      ) : (
        <div className="record-list">
          {results.map((m) => (
            <div key={m.id} className="record">
              <Button
                variant="ghost"
                size="free"
                className="record-content block hover:bg-transparent"
                onClick={() => setDetail(m)}
              >
                <h3>{m.content}</h3>
                <div className="record-meta">
                  <span className="text-primary">{m.category}</span>
                  <span>·</span>
                  <span>{dateLabel(m.createdAt)}</span>
                  <span>· Session only</span>
                  {m.pinned && <Pin className="size-3 text-primary" />}
                </div>
              </Button>
              <div className="record-actions">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={m.pinned ? "Unpin memory" : "Pin memory"}
                  title={m.pinned ? "Unpin memory" : "Pin memory"}
                  onClick={() => putMemory({ ...m, pinned: !m.pinned })}
                >
                  <Pin className={m.pinned ? "text-primary" : ""} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Edit memory"
                  title="Edit memory"
                  onClick={() => setEditor(m)}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Delete memory"
                  title="Delete memory"
                  onClick={() => setDeleting(m)}
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
      {editor && (
        <MemoryEditor
          key={editor === "new" ? "new" : editor.id}
          open
          onClose={() => setEditor(null)}
          {...(editor !== "new" ? { initial: editor } : {})}
        />
      )}
      <Dialog
        open={Boolean(detail)}
        onOpenChange={(value) => {
          if (!value) setDetail(null);
        }}
      >
        <DialogContent className="dialog-content">
          <DialogTitle>Memory detail</DialogTitle>
          <DialogDescription data-description>
            {detail?.category} · Session-only record
          </DialogDescription>
          <p className="break-words leading-7">{detail?.content}</p>
          {detail && detail.relatedIds.length > 0 && (
            <div>
              <h3 className="mb-3">Related memories</h3>
              {memories
                .filter((m) => detail.relatedIds.includes(m.id))
                .map((m) => (
                  <p key={m.id}>{m.content}</p>
                ))}
            </div>
          )}
          <Button
            onClick={() => {
              setEditor(detail);
              setDetail(null);
            }}
          >
            <Pencil />
            Edit memory
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(deleting)}
        onOpenChange={(value) => {
          if (!value) setDeleting(null);
        }}
      >
        <DialogContent className="dialog-content">
          <DialogTitle>Delete this memory?</DialogTitle>
          <DialogDescription data-description>
            This session record and any related links will be removed.
          </DialogDescription>
          <Button
            variant="destructive"
            onClick={() => {
              if (deleting) removeMemory(deleting.id);
              setDeleting(null);
            }}
          >
            <Trash2 />
            Delete memory
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
