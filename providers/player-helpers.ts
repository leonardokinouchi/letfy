import { AudioItem, PlayerMode, PlaylistItem, QueueContext } from "@/types/app";

export function isAudioReady(audio: AudioItem) {
  return audio.status === "ready";
}

function shuffleArray<T>(input: T[]): T[] {
  const arr = [...input];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getContextQueueIds(context: QueueContext, audios: AudioItem[], playlists: PlaylistItem[]) {
  const readyIds = audios.filter(isAudioReady).map((audio) => audio.audioId);

  if (context.type === "library") {
    return readyIds;
  }

  const playlist = playlists.find((item) => item.playlistId === context.playlistId);
  const playlistIds = playlist?.audioIds ?? [];
  const readySet = new Set(readyIds);
  return playlistIds.filter((audioId) => readySet.has(audioId));
}

export function buildQueue(
  context: QueueContext,
  audios: AudioItem[],
  playlists: PlaylistItem[],
  mode: PlayerMode,
  anchorAudioId?: string
) {
  const baseQueue = getContextQueueIds(context, audios, playlists);
  if (baseQueue.length === 0) {
    return { queueIds: [] as string[], index: -1 };
  }

  const anchor = anchorAudioId && baseQueue.includes(anchorAudioId) ? anchorAudioId : baseQueue[0];
  if (mode === "aleatorio") {
    const rest = shuffleArray(baseQueue.filter((id) => id !== anchor));
    return { queueIds: [anchor, ...rest], index: 0 };
  }

  return { queueIds: baseQueue, index: Math.max(0, baseQueue.indexOf(anchor)) };
}
