import type { ReactNode, ComponentType } from "react";
import { AudioLines, ArrowUpRight, Info, ShieldCheck } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
export function Brand() {
  return (
    <div className="wordmark">
      <AudioLines className="brand-symbol" strokeWidth={2.5} />
      <span>
        PUCHUUU<span className="text-primary">.</span>
      </span>
    </div>
  );
}
export function Heading({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}
export function SessionNotice() {
  return (
    <div className="session-notice">
      <Info />
      <span>
        UI prototype · Session-only data. Storage and native integrations are not connected.
      </span>
    </div>
  );
}
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon">
        <Icon />
      </div>
      <h2>{title}</h2>
      <p>{description}</p>
      {action}
    </div>
  );
}
export function SectionLink({
  to,
  children,
}: {
  to: "/memories" | "/reminders" | "/models" | "/activity" | "/quick-actions";
  children: ReactNode;
}) {
  return (
    <Button asChild variant="link" size="free">
      <Link className="section-link" to={to}>
        {children}
        <ArrowUpRight className="size-3" />
      </Link>
    </Button>
  );
}
export function PrivacyFootnote() {
  return (
    <div className="onboarding-note">
      <ShieldCheck />
      <span>
        Permanent memories are saved only when you explicitly ask. No permissions are requested
        during setup.
      </span>
    </div>
  );
}
export function dateLabel(value: string) {
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
export function leafHead(title: string, description: string) {
  return {
    meta: [
      { title: `${title} — PUCHUUU` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} — PUCHUUU` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  };
}
