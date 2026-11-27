export type PlayerMode = "em_ordem" | "aleatorio";
export type RepeatMode = "off" | "playlist" | "track";

export type QueueContext =
  | { type: "library" }
  | { type: "playlist"; playlistId: string };

export type YoutubeResult = {
  videoId: string;
  title: string;
  channelTitle?: string;
  thumbnailUrl?: string;
  durationSeconds?: number;
};

export type AudioItem = {
  audioId: string;
  title: string;
  artist?: string;
  durationSeconds: number;
  localUri?: string;
  videoId?: string;
  thumbnailUrl?: string;
  mimeType?: string;
  fileSize?: number;
  fileName?: string;
  filePath?: string;
  streamUrl?: string;
  status: "queued" | "downloading" | "converting" | "ready" | "error";
  progress?: number;
  errorMessage?: string;
  createdAt?: string;
  jobId?: string;
};

export type PlaylistItem = {
  playlistId: string;
  name: string;
  audioIds: string[];
  createdAt?: string;
};
