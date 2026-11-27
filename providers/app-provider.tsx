import AsyncStorage from "@react-native-async-storage/async-storage";
import { Event, MediaItem, PlaybackState, PlayerCommand, RepeatMode as NativeRepeatMode } from "@rntp/player";
import TrackPlayer from "@rntp/player";
import { buildQueue } from "@/providers/player-helpers";
import { localLibrary } from "@/services/local-library";
import { searchYoutube as searchYoutubeApi } from "@/services/youtube-search";
import { ytdlpDownloader } from "@/services/ytdlp-downloader";
import {
  AudioItem,
  PlayerMode,
  PlaylistItem,
  YoutubeResult,
  QueueContext,
  RepeatMode,
} from "@/types/app";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { PermissionsAndroid, Platform } from "react-native";

type PlayerState = {
  currentAudioId: string | null;
  queueIds: string[];
  currentIndex: number;
  context: QueueContext;
  mode: PlayerMode;
  repeatMode: RepeatMode;
  isPlaying: boolean;
  positionMs: number;
  durationMs: number;
};

type AppContextValue = {
  audios: AudioItem[];
  playlists: PlaylistItem[];
  youtubeResults: YoutubeResult[];
  localSongFilter: string;
  setLocalSongFilter: (value: string) => void;
  isBootstrapping: boolean;
  isSearchingYoutube: boolean;
  errorMessage: string | null;
  refreshLibrary: () => Promise<void>;
  refreshPlaylists: () => Promise<void>;
  downloadAudio: (sourceUrl: string, title: string) => Promise<void>;
  searchYoutube: (query: string) => Promise<void>;
  downloadFromYoutube: (result: YoutubeResult) => Promise<void>;
  cancelDownload: (audioId: string) => Promise<void>;
  deleteAudio: (audioId: string) => Promise<void>;
  createPlaylist: (name: string) => Promise<boolean>;
  deletePlaylist: (playlistId: string) => Promise<void>;
  addAudioToPlaylist: (playlistId: string, audioId: string) => Promise<void>;
  removeAudioFromPlaylist: (playlistId: string, audioId: string) => Promise<void>;
  loadPlaylistDetail: (playlistId: string) => Promise<{ item: PlaylistItem; audios: AudioItem[] }>;
  playAudio: (audioId: string, context: QueueContext, mode?: PlayerMode) => Promise<void>
  playQueueIndex: (index: number) => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  stop: () => Promise<void>;
  seek: (positionMs: number) => Promise<void>;
  next: () => Promise<void>;
  previous: () => Promise<void>;
  setPlayerMode: (mode: PlayerMode) => void;
  cycleRepeatMode: () => void;
  setRepeatMode: (mode: RepeatMode) => void;
};

const PLAYER_STATE_STORAGE_KEY = "spotele_player_state_v1";
const PROGRESS_INTERVAL_MS = 500;
const PLAYER_DEBUG = __DEV__;
const wait = (milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

const AppContext = createContext<AppContextValue | null>(null);
const PlayerContext = createContext<PlayerState | null>(null);

function toErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`;
  }
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [audios, setAudios] = useState<AudioItem[]>([]);
  const [playlists, setPlaylists] = useState<PlaylistItem[]>([]);
  const [youtubeResults, setYoutubeResults] = useState<YoutubeResult[]>([]);
  const [localSongFilter, setLocalSongFilter] = useState("");
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [isSearchingYoutube, setIsSearchingYoutube] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [player, setPlayer] = useState<PlayerState>({
    currentAudioId: null,
    queueIds: [],
    currentIndex: -1,
    context: { type: "library" },
    mode: "em_ordem",
    repeatMode: "off",
    isPlaying: false,
    positionMs: 0,
    durationMs: 0,
  });

  const audiosRef = useRef<AudioItem[]>([]);
  const playlistsRef = useRef<PlaylistItem[]>([]);
  const playerRef = useRef<PlayerState>(player);
  const rntpReadyRef = useRef(false);
  const hasRetriedAfterErrorRef = useRef(false);
  const downloadPollBusyRef = useRef(false);
  const startingDownloadsRef = useRef(new Set<string>());
  const searchSequenceRef = useRef(0);

  useEffect(() => {
    audiosRef.current = audios;
  }, [audios]);

  useEffect(() => {
    playlistsRef.current = playlists;
  }, [playlists]);

  useEffect(() => {
    playerRef.current = player;
  }, [player]);

  const logPlayer = useCallback((message: string, data?: Record<string, unknown>) => {
    if (!PLAYER_DEBUG) {
      return;
    }
    if (data) {
      console.log(`[spotele-player] ${message}`, data);
      return;
    }
    console.log(`[spotele-player] ${message}`);
  }, []);

  const debugDumpPlayerState = useCallback(
    (tag: string) => {
      if (!PLAYER_DEBUG || !rntpReadyRef.current) {
        return;
      }
      try {
        const playbackState = TrackPlayer.getPlaybackState();
        const isPlayingNow = TrackPlayer.isPlaying();
        const progress = TrackPlayer.getProgress();
        const activeItem = TrackPlayer.getActiveMediaItem();
        const activeIndex = TrackPlayer.getActiveMediaItemIndex();
        const queueSize = TrackPlayer.getQueue().length;
        logPlayer(`snapshot:${tag}`, {
          playbackState,
          isPlayingNow,
          position: progress.position,
          duration: progress.duration,
          activeMediaId: activeItem?.mediaId ?? null,
          activeIndex,
          queueSize,
        });
      } catch (error) {
        logPlayer(`snapshot:${tag}:error`, { error: toErrorMessage(error) });
      }
    },
    [logPlayer]
  );

  const refreshLibrary = useCallback(async () => {
    const items = await localLibrary.getAudios();
    audiosRef.current = items;
    setAudios(items);
  }, []);

  const refreshPlaylists = useCallback(async () => {
    const items = await localLibrary.getPlaylists();
    playlistsRef.current = items;
    setPlaylists(items);
  }, []);

  const savePlayerState = useCallback(async () => {
    const state = {
      currentAudioId: playerRef.current.currentAudioId,
      mode: playerRef.current.mode,
      repeatMode: playerRef.current.repeatMode,
      context: playerRef.current.context,
    };
    await AsyncStorage.setItem(PLAYER_STATE_STORAGE_KEY, JSON.stringify(state));
  }, []);

  const ensureTrackPlayerReady = useCallback(() => {
    if (rntpReadyRef.current) {
      logPlayer("ensureTrackPlayerReady:already-ready");
      return;
    }

    try {
      logPlayer("ensureTrackPlayerReady:setup:start");
      TrackPlayer.setupPlayer({
        contentType: "music",
        handleAudioBecomingNoisy: true,
        android: {
          wakeMode: "network",
        },
      });
      logPlayer("ensureTrackPlayerReady:setup:ok");
    } catch (error) {
      const message = toErrorMessage(error);
      const alreadyInitialized = message.toLowerCase().includes("already") && message.toLowerCase().includes("initialized");
      if (!alreadyInitialized) {
        logPlayer("ensureTrackPlayerReady:setup:error", { error: message });
        throw error;
      }
      logPlayer("ensureTrackPlayerReady:setup:already-initialized");
    }

    try {
      TrackPlayer.setCommands({
        capabilities: [
          PlayerCommand.PlayPause,
          PlayerCommand.Next,
          PlayerCommand.Previous,
          PlayerCommand.Seek,
          PlayerCommand.SkipForward,
          PlayerCommand.SkipBackward,
        ],
        handling: "native",
        forwardInterval: 15,
        backwardInterval: 15,
      });
      logPlayer("ensureTrackPlayerReady:setCommands:ok");
    } catch (error) {
      logPlayer("ensureTrackPlayerReady:setCommands:error", { error: toErrorMessage(error) });
      throw error;
    }

    rntpReadyRef.current = true;
    TrackPlayer.setRepeatMode(playerRef.current.repeatMode === "track" ? NativeRepeatMode.One : playerRef.current.repeatMode === "playlist" ? NativeRepeatMode.All : NativeRepeatMode.Off);
    debugDumpPlayerState("after-setup");
  }, [debugDumpPlayerState, logPlayer]);

  const queueToMediaItems = useCallback((queueIds: string[]) => {
    const byId = new Map(audiosRef.current.map((audio) => [audio.audioId, audio]));
    const mediaItems: MediaItem[] = [];

    for (const audioId of queueIds) {
      const audio = byId.get(audioId);
      if (!audio) {
        continue;
      }
      mediaItems.push({
        mediaId: audio.audioId,
        url: {
          uri: audio.localUri || "",
        },
        title: audio.title,
        artist: audio.artist || "Letfy",
        albumTitle: "Letfy",
        artworkUrl: audio.thumbnailUrl,
        duration: audio.durationSeconds,
        mimeType: audio.mimeType || "audio/mpeg",
      });
    }

    return mediaItems;
  }, []);

  const loadQueueAtIndex = useCallback(
    async (queueIds: string[], index: number, startAtMs: number, autoplay: boolean) => {
      if (queueIds.length === 0 || index < 0 || index >= queueIds.length) {
        return;
      }
      ensureTrackPlayerReady();

      const mediaItems = queueToMediaItems(queueIds);
      logPlayer("loadQueueAtIndex", {
        requestedQueueLength: queueIds.length,
        mediaItemsLength: mediaItems.length,
        index,
        startAtMs,
        autoplay,
      });
      if (mediaItems.length === 0 || index >= mediaItems.length) {
        throw new Error("Nenhuma faixa valida para reproducao.");
      }

      let nativeQueueReady = false;
      for (let attempt = 0; attempt < 40; attempt += 1) {
        TrackPlayer.setMediaItems(mediaItems, index);
        await wait(100);
        const nativeQueue = TrackPlayer.getQueue();
        if (
          nativeQueue.length === mediaItems.length &&
          nativeQueue[index]?.mediaId === mediaItems[index]?.mediaId
        ) {
          nativeQueueReady = true;
          break;
        }
      }
      if (!nativeQueueReady) {
        throw new Error("O player nativo não ficou pronto a tempo.");
      }
      TrackPlayer.setRepeatMode(playerRef.current.repeatMode === "track" ? NativeRepeatMode.One : playerRef.current.repeatMode === "playlist" ? NativeRepeatMode.All : NativeRepeatMode.Off);

      TrackPlayer.setCommands({
        capabilities: [
          PlayerCommand.PlayPause,
          PlayerCommand.Next,
          PlayerCommand.Previous,
          PlayerCommand.Seek,
          PlayerCommand.SkipForward,
          PlayerCommand.SkipBackward,
        ],
        handling: "native",
        forwardInterval: 15,
        backwardInterval: 15,
      });
      if (startAtMs > 0) {
        TrackPlayer.seekTo(startAtMs / 1000);
      }

      if (autoplay) {
        TrackPlayer.play();
        logPlayer("loadQueueAtIndex:play:called", {
          mediaId: mediaItems[index]?.mediaId ?? null,
          streamUrl: typeof mediaItems[index]?.url === "object" ? mediaItems[index]?.url?.uri : mediaItems[index]?.url,
        });
      } else {
        TrackPlayer.pause();
        logPlayer("loadQueueAtIndex:pause:called");
      }
      debugDumpPlayerState("after-loadQueueAtIndex");
    },
    [debugDumpPlayerState, ensureTrackPlayerReady, logPlayer, queueToMediaItems]
  );

  const playByIndex = useCallback(
    async (nextIndex: number, startAtMs = 0, queueOverride?: string[]) => {
      const state = playerRef.current;
      const effectiveQueue = queueOverride ?? state.queueIds;
      if (nextIndex < 0 || nextIndex >= effectiveQueue.length) {
        logPlayer("playByIndex:ignored-out-of-range", { nextIndex, queueLength: effectiveQueue.length });
        return;
      }

      logPlayer("playByIndex:start", { nextIndex, startAtMs });
      await loadQueueAtIndex(effectiveQueue, nextIndex, startAtMs, true);
      const nextAudioId = effectiveQueue[nextIndex];
      playerRef.current = { ...playerRef.current, currentAudioId: nextAudioId, currentIndex: nextIndex, isPlaying: true };
      setPlayer((prev) => ({
        ...prev,
        currentAudioId: nextAudioId,
        currentIndex: nextIndex,
        isPlaying: true,
      }));

      await savePlayerState();
      debugDumpPlayerState("after-playByIndex");
    },
    [debugDumpPlayerState, loadQueueAtIndex, logPlayer, savePlayerState]
  );

  const downloadAudio = useCallback(async (sourceUrl: string, title: string) => {
    setErrorMessage(null);
    try {
      await localLibrary.downloadAudio(sourceUrl, title);
      await refreshLibrary();
    } catch (error: any) {
      setErrorMessage(error.message || "Falha ao baixar áudio.");
      throw error;
    }
  }, [refreshLibrary]);

  const searchYoutube = useCallback(async (query: string) => {
    const value = query.trim();
    if (!value) return;
    const sequence = ++searchSequenceRef.current;
    setIsSearchingYoutube(true);
    setErrorMessage(null);
    try {
      const results = await searchYoutubeApi(value);
      if (sequence === searchSequenceRef.current) setYoutubeResults(results);
    }
    catch (error: any) { if (sequence === searchSequenceRef.current) setErrorMessage(error.message || "Falha ao pesquisar no YouTube."); }
    finally { if (sequence === searchSequenceRef.current) setIsSearchingYoutube(false); }
  }, []);

  const downloadFromYoutube = useCallback(async (result: YoutubeResult) => {
    if (startingDownloadsRef.current.has(result.videoId)) return;
    startingDownloadsRef.current.add(result.videoId);
    setErrorMessage(null);
    let createdJobId: string | null = null;
    try {
      const existing = await localLibrary.getAudioByVideoId(result.videoId);
      if (existing?.status === "ready") {
        throw new Error("Esta música já está na biblioteca.");
      }
      if (existing?.status === "queued" || existing?.status === "downloading" || existing?.status === "converting") {
        return;
      }

      if (Platform.OS === "android" && Platform.Version >= 33) {
        await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      }

      const job = await ytdlpDownloader.start(result.videoId, result.title);
      createdJobId = job.jobId;
      await localLibrary.beginYoutubeDownload(result, job.jobId);
      await refreshLibrary();
    } catch (error: any) {
      if (createdJobId) await ytdlpDownloader.cancel(createdJobId).catch(() => undefined);
      setErrorMessage(error.message || "Falha ao iniciar o download.");
      throw error;
    } finally {
      startingDownloadsRef.current.delete(result.videoId);
    }
  }, [refreshLibrary]);

  const cancelDownload = useCallback(async (audioId: string) => {
    const audio = await localLibrary.getAudio(audioId);
    if (!audio?.jobId) return;
    await ytdlpDownloader.cancel(audio.jobId).catch(() => undefined);
    await localLibrary.updateDownload(audioId, {
      status: "error",
      progress: 0,
      errorMessage: "Download cancelado.",
    });
    await refreshLibrary();
  }, [refreshLibrary]);

  const syncActiveDownloads = useCallback(async () => {
    if (downloadPollBusyRef.current) return;
    const active = audiosRef.current.filter(
      (audio) => audio.jobId && (audio.status === "queued" || audio.status === "downloading" || audio.status === "converting")
    );
    if (active.length === 0) return;

    downloadPollBusyRef.current = true;
    let changed = false;
    try {
      for (const audio of active) {
        try {
          const job = await ytdlpDownloader.get(audio.jobId!);
          if (job.state === "queued") {
            if (audio.status !== "queued" || audio.progress !== job.progress) {
              await localLibrary.updateDownload(audio.audioId, { status: "queued", progress: job.progress });
              changed = true;
            }
          } else if (job.state === "running") {
            if (audio.status !== "downloading" || audio.progress !== job.progress) {
              await localLibrary.updateDownload(audio.audioId, { status: "downloading", progress: job.progress });
              changed = true;
            }
          } else if (job.state === "succeeded") {
            if (!job.localUri) throw new Error("O Android não retornou o arquivo baixado.");
            await localLibrary.updateDownload(audio.audioId, {
              status: "ready",
              progress: 100,
              localUri: job.localUri,
              fileName: job.fileName,
              mimeType: job.mimeType,
              fileSize: job.fileSize,
              durationSeconds: job.durationSeconds,
            });
            changed = true;
          } else if (job.state === "failed" || job.state === "cancelled" || job.state === "unknown") {
            await localLibrary.updateDownload(audio.audioId, {
              status: "error",
              progress: 0,
              errorMessage: job.error || (job.state === "cancelled" ? "Download cancelado." : "O download falhou."),
            });
            changed = true;
          }
        } catch {
          // Falhas transitórias de consulta serão tentadas novamente no próximo ciclo.
        }
      }
      if (changed) await refreshLibrary();
    } finally {
      downloadPollBusyRef.current = false;
    }
  }, [refreshLibrary]);

  useEffect(() => {
    void syncActiveDownloads();
    const timer = setInterval(() => void syncActiveDownloads(), 1000);
    return () => clearInterval(timer);
  }, [syncActiveDownloads]);

  const createPlaylist = useCallback(
    async (name: string) => {
      const value = name.trim();
      if (!value) {
        return false;
      }
      setErrorMessage(null);
      try {
        await localLibrary.createPlaylist(value);
        await refreshPlaylists();
        return true;
      } catch (error: any) {
        setErrorMessage(error.message || "Falha ao criar playlist.");
        return false;
      }
    },
    [refreshPlaylists]
  );

  const addAudioToPlaylist = useCallback(
    async (playlistId: string, audioId: string) => {
      setErrorMessage(null);
      try {
        await localLibrary.updatePlaylist(playlistId, (playlist) => {
          if (!playlist.audioIds.includes(audioId)) playlist.audioIds.push(audioId);
        });
        await refreshPlaylists();
      } catch (error: any) {
        setErrorMessage(error.message || "Falha ao adicionar musica na playlist.");
      }
    },
    [refreshPlaylists]
  );

  const removeAudioFromPlaylist = useCallback(
    async (playlistId: string, audioId: string) => {
      setErrorMessage(null);
      try {
        await localLibrary.updatePlaylist(playlistId, (playlist) => {
          playlist.audioIds = playlist.audioIds.filter((id) => id !== audioId);
        });
        await refreshPlaylists();
      } catch (error: any) {
        setErrorMessage(error.message || "Falha ao remover musica da playlist.");
      }
    },
    [refreshPlaylists]
  );

  const deletePlaylist = useCallback(
    async (playlistId: string) => {
      setErrorMessage(null);
      try {
        await localLibrary.deletePlaylist(playlistId);
        await refreshPlaylists();
      } catch (error: any) {
        setErrorMessage(error.message || "Falha ao excluir playlist.");
        throw error;
      }
    },
    [refreshPlaylists]
  );

  const loadPlaylistDetail = useCallback(async (playlistId: string) => {
    return localLibrary.getPlaylist(playlistId);
  }, []);

  const deleteAudio = useCallback(async (audioId: string) => {
    const audio = await localLibrary.getAudio(audioId);
    if (audio?.jobId && (audio.status === "queued" || audio.status === "downloading" || audio.status === "converting")) {
      await ytdlpDownloader.cancel(audio.jobId).catch(() => undefined);
    }
    if (playerRef.current.currentAudioId === audioId) {
      try {
        ensureTrackPlayerReady();
        TrackPlayer.stop();
        TrackPlayer.clear();
      } catch { /* o catálogo ainda será removido */ }
      playerRef.current = { ...playerRef.current, currentAudioId: null, queueIds: [], currentIndex: -1, isPlaying: false, positionMs: 0, durationMs: 0 };
      setPlayer(playerRef.current);
      await savePlayerState();
    } else if (rntpReadyRef.current && playerRef.current.queueIds.includes(audioId)) {
      const index = TrackPlayer.getQueue().findIndex((item) => item.mediaId === audioId);
      if (index >= 0) TrackPlayer.removeMediaItem(index);
    }
    await localLibrary.deleteAudio(audioId);
    await Promise.all([refreshLibrary(), refreshPlaylists()]);
  }, [ensureTrackPlayerReady, refreshLibrary, refreshPlaylists, savePlayerState]);

  const stop = useCallback(async () => {
    try {
      ensureTrackPlayerReady();
      logPlayer("stop:called");
      TrackPlayer.stop();
      TrackPlayer.clear();
    } catch {
      // ignore - state reset below keeps UI consistent
    }

    const nextState = {
      ...playerRef.current,
      currentAudioId: null,
      queueIds: [],
      currentIndex: -1,
      isPlaying: false,
      positionMs: 0,
      durationMs: 0,
    };
    playerRef.current = nextState;
    setPlayer(nextState);
    await savePlayerState();
    debugDumpPlayerState("after-stop");
  }, [debugDumpPlayerState, ensureTrackPlayerReady, logPlayer, savePlayerState]);

  const playAudio = useCallback(
    async (audioId: string, context: QueueContext, mode = playerRef.current.mode) => {
      setErrorMessage(null);
      hasRetriedAfterErrorRef.current = false;
      const queue = buildQueue(context, audiosRef.current, playlistsRef.current, mode, audioId);
      logPlayer("playAudio:requested", {
        audioId,
        contextType: context.type,
        queueLength: queue.queueIds.length,
        index: queue.index,
      });
      if (queue.queueIds.length === 0 || queue.index < 0) {
        setErrorMessage("Nao existe musica pronta para reproduzir nesse contexto.");
        logPlayer("playAudio:no-ready-track");
        return;
      }

      setPlayer((prev) => ({
        ...prev,
        mode,
        context,
        queueIds: queue.queueIds,
        currentIndex: queue.index,
        currentAudioId: queue.queueIds[queue.index] || null,
        positionMs: 0,
      }));
      playerRef.current = {
        ...playerRef.current,
        mode,
        context,
        queueIds: queue.queueIds,
        currentIndex: queue.index,
        currentAudioId: queue.queueIds[queue.index] || null,
        positionMs: 0,
      };

      try {
        await playByIndex(queue.index, 0, queue.queueIds);
      } catch (error: any) {
        setErrorMessage(error?.message || "Falha ao iniciar reproducao.");
        logPlayer("playAudio:error", { error: toErrorMessage(error) });
      }
    },
    [logPlayer, playByIndex]
  );

  const pause = useCallback(async () => {
    try {
      ensureTrackPlayerReady();
      TrackPlayer.pause();
      logPlayer("pause:called");
    } catch {
      // noop
    }
    setPlayer((prev) => ({ ...prev, isPlaying: false }));
    debugDumpPlayerState("after-pause");
  }, [debugDumpPlayerState, ensureTrackPlayerReady, logPlayer]);

  const resume = useCallback(async () => {
    try {
      ensureTrackPlayerReady();
      setErrorMessage(null);
      setPlayer((prev) => ({ ...prev, isPlaying: true }));
      logPlayer("resume:called");
      TrackPlayer.play();
      debugDumpPlayerState("after-resume");
    } catch (error: any) {
      setErrorMessage(error?.message || "Falha ao retomar reproducao.");
      logPlayer("resume:error", { error: toErrorMessage(error) });
    }
  }, [debugDumpPlayerState, ensureTrackPlayerReady, logPlayer]);

  const seek = useCallback(
    async (positionMs: number) => {
      ensureTrackPlayerReady();
      TrackPlayer.seekTo(Math.max(0, positionMs) / 1000);
      logPlayer("seek:called", { positionMs });
    },
    [ensureTrackPlayerReady, logPlayer]
  );

  const playFollowingTrack = useCallback(
    async (stateOverride?: PlayerState) => {
      const state = stateOverride ?? playerRef.current;
      if (state.queueIds.length === 0) {
        return false;
      }

      const currentIndex = state.currentIndex >= 0 ? state.currentIndex : 0;
      if (state.repeatMode === "track") {
        await playByIndex(currentIndex, 0, state.queueIds);
        return true;
      }

      const hasNext = currentIndex < state.queueIds.length - 1;
      if (hasNext) {
        await playByIndex(currentIndex + 1, 0, state.queueIds);
        return true;
      }

      if (state.repeatMode === "playlist") {
        await playByIndex(0, 0, state.queueIds);
        return true;
      }

      return false;
    },
    [playByIndex]
  );

  const next = useCallback(async () => {
    try {
      ensureTrackPlayerReady();
      const state = playerRef.current;
      const queueLength = state.queueIds.length;
      if (queueLength === 0) {
        await stop();
        return;
      }

      const currentIndex = state.currentIndex >= 0 ? state.currentIndex : 0;
      let nextIndex = currentIndex + 1;
      if (nextIndex >= queueLength) {
        if (state.repeatMode === "playlist") {
          nextIndex = 0;
        } else {
          await stop();
          return;
        }
      }

      logPlayer("next:called", { currentIndex, nextIndex, repeatMode: state.repeatMode });
      await playByIndex(nextIndex, 0, state.queueIds);
      debugDumpPlayerState("after-next");
    } catch {
      await stop();
    }
  }, [debugDumpPlayerState, ensureTrackPlayerReady, logPlayer, playByIndex, stop]);

  const previous = useCallback(async () => {
    try {
      ensureTrackPlayerReady();
      const state = playerRef.current;
      if (state.queueIds.length === 0) {
        await stop();
        return;
      }

      const currentProgress = TrackPlayer.getProgress();
      logPlayer("previous:called", { position: currentProgress.position });
      if (currentProgress.position > 4) {
        TrackPlayer.seekTo(0);
        TrackPlayer.play();
        debugDumpPlayerState("after-previous-restart");
        return;
      }

      const currentIndex = state.currentIndex >= 0 ? state.currentIndex : 0;
      let previousIndex = currentIndex - 1;
      if (previousIndex < 0) {
        if (state.repeatMode === "playlist") {
          previousIndex = state.queueIds.length - 1;
        } else {
          previousIndex = 0;
        }
      }

      await playByIndex(previousIndex, 0, state.queueIds);
      debugDumpPlayerState("after-previous-skip");
    } catch (error: any) {
      setErrorMessage(error?.message || "Falha ao reproduzir faixa anterior.");
      logPlayer("previous:error", { error: toErrorMessage(error) });
    }
  }, [debugDumpPlayerState, ensureTrackPlayerReady, logPlayer, playByIndex, stop]);

  const setRepeatMode = useCallback(
    (mode: RepeatMode) => {
      try {
        ensureTrackPlayerReady();
        TrackPlayer.setRepeatMode(mode === "track" ? NativeRepeatMode.One : mode === "playlist" ? NativeRepeatMode.All : NativeRepeatMode.Off);
      } catch (error: any) {
        setErrorMessage(error?.message || "Falha ao alterar repetição.");
        return;
      }
      playerRef.current = {
        ...playerRef.current,
        repeatMode: mode,
      };
      setPlayer((prev) => ({
        ...prev,
        repeatMode: mode,
      }));
      void savePlayerState();
      debugDumpPlayerState("after-setRepeatMode");
    },
    [debugDumpPlayerState, ensureTrackPlayerReady, savePlayerState]
  );

  const cycleRepeatMode = useCallback(() => {
    const current = playerRef.current.repeatMode;
    const nextMode: RepeatMode = current === "off" ? "playlist" : current === "playlist" ? "track" : "off";
    setRepeatMode(nextMode);
  }, [setRepeatMode]);

  const setPlayerMode = useCallback(
    (mode: PlayerMode) => {
      const state = playerRef.current;
      const rebuilt = buildQueue(
        state.context,
        audiosRef.current,
        playlistsRef.current,
        mode,
        state.currentAudioId || undefined
      );

      const nextCurrentAudioId =
        rebuilt.index >= 0 && rebuilt.index < rebuilt.queueIds.length ? rebuilt.queueIds[rebuilt.index] : null;
      const nextState = {
        ...state,
        mode,
        queueIds: rebuilt.queueIds,
        currentIndex: rebuilt.index,
        currentAudioId: nextCurrentAudioId,
      };
      playerRef.current = nextState;
      setPlayer(nextState);

      if (rebuilt.queueIds.length > 0 && rebuilt.index >= 0) {
        void loadQueueAtIndex(rebuilt.queueIds, rebuilt.index, state.positionMs, state.isPlaying).catch((error: any) => {
          setErrorMessage(error?.message || "Falha ao atualizar fila no novo modo.");
        });
      } else if (state.isPlaying) {
        void stop();
      }

      void savePlayerState();
      debugDumpPlayerState("after-setPlayerMode");
    },
    [debugDumpPlayerState, loadQueueAtIndex, savePlayerState, stop]
  );

  const handlePlaybackEnded = useCallback(async () => {
    const state = playerRef.current;
    logPlayer("handlePlaybackEnded:start", {
      currentIndex: state.currentIndex,
      queueLength: state.queueIds.length,
      repeatMode: state.repeatMode,
    });

    try {
      const advanced = await playFollowingTrack(state);
      if (!advanced) {
        await stop();
      }
    } catch (error: any) {
      setErrorMessage(error?.message || "Falha ao avancar para a proxima faixa.");
      await stop();
    }
  }, [logPlayer, playFollowingTrack, stop]);

  useEffect(() => {
    const isPlayingSub = TrackPlayer.addEventListener(Event.IsPlayingChanged, ({ playing }) => {
      logPlayer("event:IsPlayingChanged", { playing });
      setPlayer((prev) => ({ ...prev, isPlaying: playing }));
    });

    const transitionSub = TrackPlayer.addEventListener(Event.MediaItemTransition, ({ item, index }) => {
      logPlayer("event:MediaItemTransition", {
        mediaId: typeof item?.mediaId === "string" ? item.mediaId : null,
        index,
      });
      const mediaId = typeof item?.mediaId === "string" ? item.mediaId : null;
      playerRef.current = { ...playerRef.current, currentAudioId: mediaId, currentIndex: typeof index === "number" ? index : playerRef.current.currentIndex };
      setPlayer((prev) => ({
        ...prev,
        currentAudioId: mediaId,
        currentIndex: typeof index === "number" ? index : prev.currentIndex,
      }));
      void savePlayerState();
    });

    const errorSub = TrackPlayer.addEventListener(Event.PlaybackError, ({ message }) => {
      logPlayer("event:PlaybackError", { message });
      if (!hasRetriedAfterErrorRef.current) {
        hasRetriedAfterErrorRef.current = true;
        try {
          TrackPlayer.retry();
          TrackPlayer.play();
          return;
        } catch {
          // Fall through and surface error below.
        }
      }
      setPlayer((prev) => ({ ...prev, isPlaying: false }));
      setErrorMessage(message || "Falha ao reproduzir audio.");
    });

    const endSub = TrackPlayer.addEventListener(Event.PlaybackStateChanged, ({ state }) => {
      logPlayer("event:PlaybackStateChanged", { state });
      if (state === PlaybackState.Ready) {
        hasRetriedAfterErrorRef.current = false;
      }
      if (state === PlaybackState.Ended) {
        void handlePlaybackEnded();
      }
    });

    return () => {
      isPlayingSub.remove();
      transitionSub.remove();
      errorSub.remove();
      endSub.remove();
    };
  }, [handlePlaybackEnded, logPlayer, savePlayerState]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (!rntpReadyRef.current) {
        return;
      }
      try {
        const progress = TrackPlayer.getProgress();
        const activeItem = TrackPlayer.getActiveMediaItem();
        const activeIndex = TrackPlayer.getActiveMediaItemIndex();
        const queue = TrackPlayer.getQueue();
        const rawDurationMs = Math.floor(progress.duration * 1000);
        const rawPositionMs = Math.floor(progress.position * 1000);
        setPlayer((prev) => ({
          ...prev,
          currentAudioId: typeof activeItem?.mediaId === "string" ? activeItem.mediaId : prev.currentAudioId,
          currentIndex: activeIndex ?? prev.currentIndex,
          queueIds: queue
            .map((item) => (typeof item.mediaId === "string" ? item.mediaId : null))
            .filter((value): value is string => Boolean(value)),
          positionMs: Number.isFinite(rawPositionMs) && rawPositionMs > 0 ? rawPositionMs : 0,
          durationMs: Number.isFinite(rawDurationMs) && rawDurationMs > 0 ? rawDurationMs : 0,
        }));
      } catch {
        // noop
      }
    }, PROGRESS_INTERVAL_MS);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let mounted = true;
    const bootstrap = async () => {
      try {
        logPlayer("bootstrap:start");
        await localLibrary.initialize();
        await Promise.all([refreshLibrary(), refreshPlaylists()]);

        const raw = await AsyncStorage.getItem(PLAYER_STATE_STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw) as Partial<PlayerState>;
          if (saved.mode === "em_ordem" || saved.mode === "aleatorio") {
            setPlayer((prev) => ({ ...prev, mode: saved.mode as PlayerMode }));
          }
          if (saved.repeatMode === "off" || saved.repeatMode === "playlist" || saved.repeatMode === "track") {
            setPlayer((prev) => ({ ...prev, repeatMode: saved.repeatMode as RepeatMode }));
          }
          if (saved.context && (saved.context.type === "library" || saved.context.type === "playlist")) {
            setPlayer((prev) => ({ ...prev, context: saved.context as QueueContext }));
          }
        }
      } catch (error: any) {
        if (mounted) {
          setErrorMessage(error.message || "Falha ao iniciar app.");
          logPlayer("bootstrap:error", { error: toErrorMessage(error) });
        }
      } finally {
        if (mounted) {
          setIsBootstrapping(false);
          logPlayer("bootstrap:done");
          debugDumpPlayerState("after-bootstrap");
        }
      }
    };
    void bootstrap();

    return () => {
      mounted = false;
    };
  }, [debugDumpPlayerState, logPlayer, refreshLibrary, refreshPlaylists]);

  const value = useMemo<AppContextValue>(
    () => ({
      audios,
      playlists,
      youtubeResults,
      localSongFilter,
      setLocalSongFilter,
      isBootstrapping,
      isSearchingYoutube,
      errorMessage,
      refreshLibrary,
      refreshPlaylists,
      downloadAudio,
      searchYoutube,
      downloadFromYoutube,
      cancelDownload,
      deleteAudio,
      createPlaylist,
      deletePlaylist,
      addAudioToPlaylist,
      removeAudioFromPlaylist,
      loadPlaylistDetail,
      playAudio,
      playQueueIndex: playByIndex,
      pause,
      resume,
      stop,
      seek,
      next,
      previous,
      setPlayerMode,
      cycleRepeatMode,
      setRepeatMode,
    }),
    [
      audios,
      playlists,
      youtubeResults,
      localSongFilter,
      isBootstrapping,
      isSearchingYoutube,
      errorMessage,
      refreshLibrary,
      refreshPlaylists,
      downloadAudio,
      searchYoutube,
      downloadFromYoutube,
      cancelDownload,
      deleteAudio,
      createPlaylist,
      deletePlaylist,
      addAudioToPlaylist,
      removeAudioFromPlaylist,
      loadPlaylistDetail,
      playAudio,
      playByIndex,
      pause,
      resume,
      stop,
      seek,
      next,
      previous,
      setPlayerMode,
      cycleRepeatMode,
      setRepeatMode,
    ]
  );

  return <AppContext.Provider value={value}><PlayerContext.Provider value={player}>{children}</PlayerContext.Provider></AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp deve ser usado dentro de AppProvider.");
  }
  return context;
}

export function usePlayer() {
  const state = useContext(PlayerContext);
  if (!state) throw new Error("usePlayer deve ser usado dentro de AppProvider.");
  return state;
}
