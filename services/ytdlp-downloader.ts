import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";

export type NativeDownloadState = "queued" | "running" | "succeeded" | "failed" | "cancelled" | "unknown";

export type NativeDownloadJob = {
  jobId: string;
  state: NativeDownloadState;
  progress: number;
  localUri?: string;
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
  durationSeconds?: number;
  error?: string;
};

type DownloaderNativeModule = {
  startDownload(videoId: string, title: string): Promise<NativeDownloadJob>;
  getDownload(jobId: string): Promise<NativeDownloadJob>;
  cancelDownload(jobId: string): Promise<void>;
};

const nativeModule = requireOptionalNativeModule<DownloaderNativeModule>("LetfyDownloader");

function requireDownloader() {
  if (Platform.OS !== "android") {
    throw new Error("O download local com yt-dlp está disponível apenas no Android.");
  }
  if (!nativeModule) {
    throw new Error("O módulo de download não está instalado. Gere um novo APK com `npm run android`.");
  }
  return nativeModule;
}

export const ytdlpDownloader = {
  start(videoId: string, title: string) {
    return requireDownloader().startDownload(videoId, title);
  },
  get(jobId: string) {
    return requireDownloader().getDownload(jobId);
  },
  cancel(jobId: string) {
    return requireDownloader().cancelDownload(jobId);
  },
};
