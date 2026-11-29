import { useState } from "react";
import { ArrowRight, AudioLines } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { PrivacyFootnote } from "@/components/puchuuu/shared";
import { usePrototype } from "@/services/store";
export function OnboardingForm({ onDone }: { onDone: () => void }) {
  const { preferences, setPreferences, setOnboarded } = usePrototype();
  const [name, setName] = useState(preferences.name);
  const [language, setLanguage] = useState(preferences.language);
  const done = (skip: boolean) => {
    setPreferences((v) => ({ ...v, name: skip ? v.name : name.trim(), language }));
    setOnboarded(true);
    onDone();
  };
  return (
    <form
      className="dialog-form"
      onSubmit={(e) => {
        e.preventDefault();
        done(false);
      }}
    >
      <label className="field">
        Preferred name
        <Input
          autoComplete="off"
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name or a nickname"
          required
          maxLength={80}
        />
        <span className="text-muted-foreground text-xs">
          You can change it later by saying “Call me ...”.
        </span>
      </label>
      <label className="field">
        Language
        <select value={language} onChange={(e) => setLanguage(e.target.value)}>
          {["English", "Telugu", "Tanglish", "Mixed / automatic"].map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      </label>
      <PrivacyFootnote />
      <div className="notice mt-0">
        This is a UI prototype. Preferences and records last for this session only; local storage,
        AI and voice are not connected yet.
      </div>
      <Button type="submit">
        Make it personal
        <ArrowRight />
      </Button>
      <Button type="button" variant="ghost" onClick={() => done(true)}>
        Set up later
      </Button>
    </form>
  );
}
export function OnboardingDialog() {
  const { onboarded, setOnboarded } = usePrototype();
  return (
    <Dialog
      open={!onboarded}
      onOpenChange={(open) => {
        if (!open) setOnboarded(true);
      }}
    >
      <DialogContent className="dialog-content">
        <div className="onboarding-art">
          <AudioLines />A personal beginning
        </div>
        <DialogTitle>What should I call you?</DialogTitle>
        <DialogDescription data-description>
          A name, a nickname — whatever feels like you.
        </DialogDescription>
        <OnboardingForm onDone={() => setOnboarded(true)} />
      </DialogContent>
    </Dialog>
  );
}
export function OnboardingScreen() {
  const navigate = useNavigate();
  return (
    <div className="content">
      <div className="mx-auto max-w-md py-10">
        <div className="onboarding-art">
          <AudioLines />A personal beginning
        </div>
        <h1 className="font-display text-3xl mb-3">What should I call you?</h1>
        <p className="text-muted-foreground mb-8">A name, a nickname — whatever feels like you.</p>
        <OnboardingForm
          onDone={() => {
            void navigate({ to: "/" });
          }}
        />
      </div>
    </div>
  );
}
