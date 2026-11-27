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
