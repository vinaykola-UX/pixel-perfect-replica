import { useState } from "react";
import { Activity, CircleCheck, CircleX, Clock3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, Heading, SessionNotice, dateLabel } from "@/components/puchuuu/shared";
import { usePrototype } from "@/services/store";
export function ActivityScreen() {
  const { activity } = usePrototype();
  const [filter, setFilter] = useState("All");
  const results = activity.filter((a) => filter === "All" || a.status === filter);
  return (
    <div className="content">
      <Heading title="Activity" description="What was asked. What actually happened." />
      <SessionNotice />
      <div className="filters">
        {["All", "Proposed", "Awaiting confirmation", "Completed", "Failed", "Cancelled"].map(
          (f) => (
            <Button
              key={f}
              variant="filter"
              size="sm"
              data-active={f === filter}
              onClick={() => setFilter(f)}
            >
              {f}
            </Button>
          ),
        )}
      </div>
      {results.length ? (
        <div className="record-list">
          {results.map((a) => (
            <div className="record" key={a.id}>
              <div className="empty-icon">
                {a.status === "Completed" ? (
                  <CircleCheck />
                ) : a.status === "Failed" ? (
                  <CircleX />
                ) : (
                  <Clock3 />
                )}
              </div>
              <div className="record-content">
                <h3>{a.requestedAction}</h3>
                <p>{a.result}</p>
                <div className="record-meta">
                  <span
                    className={
                      a.status === "Failed"
                        ? "text-destructive"
                        : a.status === "Completed"
                          ? "text-success"
                          : "text-primary"
                    }
                  >
                    {a.status}
                  </span>
                  <span>· {dateLabel(a.createdAt)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Activity}
          title="A clean slate"
          description={
            filter === "All"
              ? "Your requested actions and their actual outcomes will appear here. Nothing has happened yet."
              : `No ${filter.toLowerCase()} actions in this session.`
          }
        />
      )}
    </div>
  );
}
