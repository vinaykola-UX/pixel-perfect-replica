import { Link, useRouterState } from "@tanstack/react-router";
import {
  AudioLines,
  Bookmark,
  Bell,
  Activity,
  Settings2,
  Cpu,
  ShieldCheck,
  ArrowUpRight,
} from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Brand } from "./shared";
import { usePrototype } from "@/services/store";
const navigation = [
  { to: "/", title: "Assistant", icon: AudioLines },
  { to: "/memories", title: "Memories", icon: Bookmark },
  { to: "/reminders", title: "Reminders", icon: Bell },
  { to: "/activity", title: "Activity", icon: Activity },
] as const;
const titles: Record<string, string> = {
  "/": "Your assistant",
  "/memories": "Your memories",
  "/reminders": "Your reminders",
  "/activity": "Action history",
  "/settings": "Your preferences",
  "/models": "Local model",
  "/onboarding": "Welcome to PUCHUUU",
  "/quick-actions": "Quick actions",
};
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { notice, setNotice } = usePrototype();
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link to="/" aria-label="PUCHUUU assistant">
          <Brand />
        </Link>
        <div className="eyebrow mt-3 ml-10">PERSONAL. PRIVATE. YOURS.</div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {navigation.map(({ to, title, icon: Icon }) => (
            <Button key={to} variant="navigation" size="free" asChild>
              <Link to={to} activeOptions={{ exact: true }}>
                <Icon />
                {title}
              </Link>
            </Button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <Button variant="navigation" size="free" asChild>
            <Link to="/models">
              <Cpu />
              Local model
              <ArrowUpRight className="ml-auto size-3" />
            </Link>
          </Button>
          <Button variant="navigation" size="free" asChild>
            <Link to="/settings">
              <Settings2 />
              Settings
            </Link>
          </Button>
          <div className="privacy-note">
            <ShieldCheck className="mt-1 size-4 shrink-0" />
            <div>
              Your space stays yours.
              <br />
              <span className="text-subtle">No cloud AI connected.</span>
            </div>
          </div>
          <div className="eyebrow mt-5 ml-3">PUCHUUU / UI FOUNDATION V0.1</div>
        </div>
      </aside>
      <main className="app-main">
        <header className="topbar">
          <div className="topbar-title">
            {titles[pathname] || "PUCHUUU"}
            <span className="prototype-tag">UI prototype</span>
          </div>
          <Link to="/" className="mobile-brand" aria-label="PUCHUUU home">
            <Brand />
          </Link>
          <div className="top-status flex items-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-2">
              <span className="status-dot" />
              Local-first
            </span>
            <Button variant="ghost" size="icon" asChild>
              <Link to="/settings" aria-label="Open settings">
                <Settings2 />
              </Link>
            </Button>
          </div>
        </header>
        {children}
      </main>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {navigation.map(({ to, title, icon: Icon }) => (
          <Button key={to} variant="navigation" size="free" asChild>
            <Link to={to} activeOptions={{ exact: true }}>
              <Icon />
              {title}
            </Link>
          </Button>
        ))}
        <Button variant="navigation" size="free" asChild>
          <Link to="/settings">
            <Settings2 />
            Settings
          </Link>
        </Button>
      </nav>
      <Dialog
        open={Boolean(notice)}
        onOpenChange={(open) => {
          if (!open) setNotice("");
        }}
      >
        <DialogContent className="dialog-content">
          <DialogTitle>Not connected yet</DialogTitle>
          <DialogDescription data-description>{notice}</DialogDescription>
          <Button variant="secondary" onClick={() => setNotice("")}>
            Got it
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
