export interface VoiceStatus {
  microphonePermission: string;
  onDeviceRecognitionAvailable: boolean;
  speechOutputReady: boolean;
}

interface VoicePlugin {
  getStatus(): Promise<VoiceStatus>;
  requestPermissions(options?: {
    permissions?: string[];
  }): Promise<{ microphone?: string }>;
  startListening(): Promise<{ text: string }>;
  stopListening(): Promise<void>;
  speak(options: { text: string }): Promise<void>;
  stopSpeaking(): Promise<void>;
}

interface WakeWordPlugin {
  getStatus(): Promise<{
    microphonePermission: boolean;
    supported: boolean;
  }>;
  start(): Promise<{ started: boolean }>;
  stop(): Promise<{ stopped: boolean }>;
  addListener(
    eventName: "wakeWordDetected" | "wakeWordError",
    listener: (event: {
      keyword?: string;
      message?: string;
    }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

declare global {
  interface Window {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      Plugins?: {
        PuchuuuVoice?: VoicePlugin;
        PuchuuuWakeWord?: WakeWordPlugin;
      };
    };
  }
}

export function getVoicePlugin(): VoicePlugin | null {
  if (typeof window === "undefined") return null;

  if (!window.Capacitor?.isNativePlatform?.()) return null;

  return window.Capacitor.Plugins?.PuchuuuVoice ?? null;
}

export function getWakeWordPlugin(): WakeWordPlugin | null {
  if (typeof window === "undefined") return null;

  if (!window.Capacitor?.isNativePlatform?.()) return null;

  return window.Capacitor.Plugins?.PuchuuuWakeWord ?? null;
}

export async function requestMicrophonePermission(): Promise<boolean> {
  const plugin = getVoicePlugin();

  if (!plugin) {
    throw new Error("PuchuuuVoice plugin is unavailable.");
  }

  const status = await plugin.getStatus();

  if (status.microphonePermission === "granted") {
    return true;
  }

  const result = await plugin.requestPermissions({
    permissions: ["microphone"],
  });

  return result.microphone === "granted";
}

export async function getNativeVoiceStatus() {
  const voice = getVoicePlugin();
  const wake = getWakeWordPlugin();

  if (!voice || !wake) {
    return {
      connected: false,
      microphoneGranted: false,
      onDeviceRecognitionAvailable: false,
      speechOutputReady: false,
      wakeWordSupported: false,
    };
  }

  const [voiceStatus, wakeStatus] = await Promise.all([
    voice.getStatus(),
    wake.getStatus(),
  ]);

  return {
    connected: true,
    microphoneGranted:
      voiceStatus.microphonePermission === "granted" ||
      wakeStatus.microphonePermission,
    onDeviceRecognitionAvailable:
      voiceStatus.onDeviceRecognitionAvailable,
    speechOutputReady: voiceStatus.speechOutputReady,
    wakeWordSupported: wakeStatus.supported,
  };
}

export async function startWakeWord(): Promise<void> {
  const plugin = getWakeWordPlugin();

  if (!plugin) {
    throw new Error("PuchuuuWakeWord plugin is unavailable.");
  }

  await plugin.start();
}

export async function stopWakeWord(): Promise<void> {
  const plugin = getWakeWordPlugin();

  if (!plugin) {
    throw new Error("PuchuuuWakeWord plugin is unavailable.");
  }

  await plugin.stop();
}

export async function listenToWakeWord(
  onDetected: () => void,
  onError: (message: string) => void,
) {
  const plugin = getWakeWordPlugin();

  if (!plugin) return () => {};

  const detected = await plugin.addListener(
    "wakeWordDetected",
    () => onDetected(),
  );

  const error = await plugin.addListener(
    "wakeWordError",
    (event) => onError(event.message || "Wake-word service failed."),
  );

  return async () => {
    await detected.remove();
    await error.remove();
  };
}
