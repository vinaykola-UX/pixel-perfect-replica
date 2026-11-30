export interface LocalLlmStatus {
  installed: boolean;
  loaded: boolean;
  sizeBytes: number;
}

export interface DownloadProgress {
  downloadedBytes: number;
  totalBytes: number;
}

interface LocalLlmPlugin {
  getStatus(): Promise<LocalLlmStatus>;
  downloadModel(): Promise<{ sizeBytes: number }>;
  loadModel(): Promise<{ loaded: boolean }>;
  generate(options: { prompt: string }): Promise<{ response: string }>;
  removeModel(): Promise<{ removed: boolean }>;
  addListener(
    eventName: "downloadProgress",
    listener: (progress: DownloadProgress) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

declare global {
  interface Window {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      Plugins?: {
        LocalLlm?: LocalLlmPlugin;
      };
    };
  }
}

function getPlugin(): LocalLlmPlugin {
  if (typeof window === "undefined") {
    throw new Error("Puchuuu is not running in a browser environment.");
  }

  const plugin = window.Capacitor?.Plugins?.LocalLlm;

  if (!plugin) {
    throw new Error(
      "Local AI plugin is unavailable. Install the latest Android APK.",
    );
  }

  return plugin;
}

export function isLocalLlmAvailable(): boolean {
  if (typeof window === "undefined") return false;

  return Boolean(
    window.Capacitor?.isNativePlatform?.() &&
      window.Capacitor?.Plugins?.LocalLlm,
  );
}

export async function getLocalLlmStatus(): Promise<LocalLlmStatus> {
  return getPlugin().getStatus();
}

export async function downloadLocalModel(): Promise<number> {
  const result = await getPlugin().downloadModel();
  return result.sizeBytes;
}

export async function loadLocalModel(): Promise<void> {
  const result = await getPlugin().loadModel();

  if (!result.loaded) {
    throw new Error("The local model could not be loaded.");
  }
}

export async function generateLocalResponse(
  prompt: string,
): Promise<string> {
  const result = await getPlugin().generate({ prompt });
  const response = result.response?.trim();

  if (!response) {
    throw new Error("Puchuuu returned an empty response.");
  }

  return response;
}

export async function removeLocalModel(): Promise<void> {
  const result = await getPlugin().removeModel();

  if (!result.removed) {
    throw new Error("The model could not be removed.");
  }
}

export async function listenToModelDownload(
  callback: (progress: DownloadProgress) => void,
) {
  return getPlugin().addListener("downloadProgress", callback);
}
