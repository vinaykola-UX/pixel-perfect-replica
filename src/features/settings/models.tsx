import { useState } from "react";
import { Cpu, Download, Trash2, HardDrive, ShieldCheck, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Heading, SessionNotice } from "@/components/puchuuu/shared";
import { usePrototype } from "@/services/store";
export function ModelsScreen() {
  const { services } = usePrototype();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const install = async () => {
    setPending(true);
    setError("");
    try {
      const result = await services.model.install();
      if (!result.ok) setError(result.reason);
    } catch {
      setError("The model integration could not be checked. Please try again.");
    } finally {
      setPending(false);
    }
  };
  return (
    <div className="content">
      <Heading title="Local model" description="A brain on your device. Not somewhere else." />
      <SessionNotice />
      <section className="model-visual">
        <div className="model-chip">
          <Cpu />
        </div>
        <span className="prototype-tag">{services.model.status}</span>
        <h2>A little intelligence, all yours.</h2>
        <p>
          No model is integrated in this frontend milestone. A compatible Android model and runtime
          will be selected after on-device testing.
        </p>
        <div className="flex gap-3">
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => {
              void install();
            }}
          >
            {pending ? <LoaderCircle className="animate-spin" /> : <Download />}Check install
            integration
          </Button>
          <Button
            variant="ghost"
            size="icon"
            disabled
            title="No model installed"
            aria-label="Remove model — no model installed"
          >
            <Trash2 />
          </Button>
        </div>
      </section>
      {error && (
        <div className="notice" data-error="true" role="alert">
          {error}
          <p>No download started and no model is running.</p>
        </div>
      )}
      <div className="settings-row">
        <div>
          <strong className="flex items-center gap-2">
            <HardDrive className="size-4 text-muted-foreground" />
            Model size
          </strong>
          <p>No model selected. Size is not yet known.</p>
        </div>
        <span className="text-xs text-muted-foreground">Not available</span>
      </div>
      <div className="settings-row">
        <div>
          <strong>Total installation target</strong>
          <p>App + model files + your local data.</p>
        </div>
        <span className="font-mono shrink-0">1–2 GB</span>
      </div>
      <div className="settings-row">
        <div>
          <strong>Runtime status</strong>
          <p>No local AI runtime is connected.</p>
        </div>
        <span className="prototype-tag">Unavailable</span>
      </div>
      <div className="privacy-note">
        <ShieldCheck className="size-4 shrink-0" />
        <span>No hosted AI API. Nothing is being downloaded or sent to a cloud model.</span>
      </div>
    </div>
  );
}
