import { useCallback, useEffect, useState } from "react";
import {
  Cpu,
  Download,
  Trash2,
  HardDrive,
  ShieldCheck,
  LoaderCircle,
  Play,
  RefreshCw,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Heading, SessionNotice } from "@/components/puchuuu/shared";
import { usePrototype } from "@/services/store";

import {
  isLocalLlmAvailable,
  getLocalLlmStatus,
  loadLocalModel,
  listenToModelDownload,
} from "@/services/local-llm";

import type { LocalLlmStatus, DownloadProgress } from "@/services/local-llm";

export function ModelsScreen() {
  const { services } = usePrototype();

  const [status, setStatus] = useState<LocalLlmStatus | null>(null);
  const [available, setAvailable] = useState(false);
  const [checking, setChecking] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [progress, setProgress] = useState<DownloadProgress>({
    downloadedBytes: 0,
    totalBytes: 0,
  });
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setChecking(true);
    setError("");

    try {
      const nativeAvailable = isLocalLlmAvailable();
      setAvailable(nativeAvailable);

      if (!nativeAvailable) {
        setStatus(null);
        return;
      }

      const result = await getLocalLlmStatus();
      setStatus(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not check local model status.",
      );
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void refresh();

    let active = true;
    let subscription: { remove: () => Promise<void> } | undefined;

    const subscribe = async () => {
      if (!isLocalLlmAvailable()) return;

      try {
        const listener = await listenToModelDownload((value) => {
          if (active) {
            setProgress(value);
          }
        });

        if (active) {
          subscription = listener;
        } else {
          await listener.remove();
        }
      } catch {
        // Download progress is optional; status refresh remains available.
      }
    };

    void subscribe();

    return () => {
      active = false;
      void subscription?.remove();
    };
  }, [refresh]);

  const download = async () => {
    setDownloading(true);
    setProgress({ downloadedBytes: 0, totalBytes: 0 });
    setError("");

    try {
      const result = await services.model.install();

      if (!result.ok) {
        throw new Error(result.reason);
      }

      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Model download failed.");
    } finally {
      setDownloading(false);
    }
  };

  const load = async () => {
    setLoading(true);
    setError("");

    try {
      await loadLocalModel();
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Model loading failed.");
    } finally {
      setLoading(false);
    }
  };

  const remove = async () => {
    if (!window.confirm("Remove the downloaded local AI model?")) return;

    setRemoving(true);
    setError("");

    try {
      const result = await services.model.remove();

      if (!result.ok) {
        throw new Error(result.reason);
      }

      setProgress({ downloadedBytes: 0, totalBytes: 0 });
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Model removal failed.");
    } finally {
      setRemoving(false);
    }
  };

  const formatBytes = (bytes: number) => {
    if (!bytes || bytes <= 0) return "Unknown";

    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const percentage =
    progress.totalBytes > 0
      ? Math.min(
          100,
          Math.round((progress.downloadedBytes / progress.totalBytes) * 100),
        )
      : 0;

  const installed = status?.installed ?? false;
  const loaded = status?.loaded ?? false;
  const busy = downloading || loading || removing;

  return (
    <div className="content">
      <Heading
        title="Local model"
        description="A brain on your device. Not somewhere else."
      />

      <SessionNotice />

      <section className="model-visual">
        <div className="model-chip">
          <Cpu />
        </div>

        <span className="prototype-tag">
          {checking
            ? "Checking"
            : !available
              ? "Unavailable"
              : loaded
                ? "Running"
                : installed
                  ? "Installed"
                  : "Not installed"}
        </span>

        <h2>A little intelligence, all yours.</h2>

        <p>
          Puchuuu uses a local Android model through llama.cpp.
          Model files stay inside the app's private storage.
        </p>

        {!available && !checking && (
          <div className="notice" role="status">
            The native Android plugin is unavailable. Open this screen
            from the installed Puchuuu Android APK.
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          {!installed && (
            <Button
              variant="outline"
              disabled={!available || checking || busy}
              onClick={() => void download()}
            >
              {downloading ? (
                <LoaderCircle className="animate-spin" />
              ) : (
                <Download />
              )}
              {downloading ? "Downloading..." : "Download model"}
            </Button>
          )}

          {installed && !loaded && (
            <Button
              disabled={busy || checking}
              onClick={() => void load()}
            >
              {loading ? (
                <LoaderCircle className="animate-spin" />
              ) : (
                <Play />
              )}
              {loading ? "Loading..." : "Load model"}
            </Button>
          )}

          {loaded && (
            <Button variant="outline" disabled>
              <Cpu />
              Model running
            </Button>
          )}

          {installed && (
            <Button
              variant="ghost"
              size="icon"
              disabled={busy}
              onClick={() => void remove()}
              title="Remove downloaded model"
              aria-label="Remove model"
            >
              {removing ? (
                <LoaderCircle className="animate-spin" />
              ) : (
                <Trash2 />
              )}
            </Button>
          )}

          <Button
            variant="ghost"
            size="icon"
            disabled={checking || busy}
            onClick={() => void refresh()}
            title="Refresh model status"
            aria-label="Refresh model status"
          >
            <RefreshCw />
          </Button>
        </div>

        {downloading && (
          <div className="mt-4 w-full">
            <div className="flex justify-between text-xs mb-2">
              <span>Downloading model</span>
              <span>{percentage}%</span>
            </div>

            <div className="h-2 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-primary transition-all"
                style={{ width: `${percentage}%` }}
              />
            </div>

            <p className="text-xs text-muted-foreground mt-2">
              {formatBytes(progress.downloadedBytes)} /{" "}
              {formatBytes(progress.totalBytes)}
            </p>
          </div>
        )}
      </section>

      {error && (
        <div className="notice" data-error="true" role="alert">
          {error}
        </div>
      )}

      <div className="settings-row">
        <div>
          <strong className="flex items-center gap-2">
            <HardDrive className="size-4 text-muted-foreground" />
            Model size
          </strong>
          <p>
            {installed
              ? formatBytes(status?.sizeBytes ?? 0)
              : "No model installed."}
          </p>
        </div>

        <span className="text-xs text-muted-foreground">
          {installed ? "Installed" : "Not available"}
        </span>
      </div>

      <div className="settings-row">
        <div>
          <strong>Runtime status</strong>
          <p>
            {!available
              ? "Native Android runtime unavailable."
              : loaded
                ? "Local inference engine is loaded."
                : installed
                  ? "Model installed but not loaded."
                  : "Waiting for model installation."}
          </p>
        </div>

        <span className="prototype-tag">
          {loaded ? "Ready" : "Inactive"}
        </span>
      </div>

      <div className="settings-row">
        <div>
          <strong>Total installation target</strong>
          <p>App + model files + your local data.</p>
        </div>

        <span className="font-mono shrink-0">1–2 GB</span>
      </div>

      <div className="privacy-note">
        <ShieldCheck className="size-4 shrink-0" />
        <span>
          No hosted AI API. Model download requires internet;
          inference is intended to run locally.
        </span>
      </div>
    </div>
  );
}
