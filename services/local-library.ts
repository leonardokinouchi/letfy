import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";
import * as SQLite from "expo-sqlite";
import { AudioItem, PlaylistItem, YoutubeResult } from "@/types/app";

const LEGACY_CATALOG_KEY = "letfy_local_catalog_v1";
const MIGRATION_KEY = "letfy_sqlite_migration_v1";
const MUSIC_DIRECTORY = `${FileSystem.documentDirectory ?? ""}music/`;
const DATABASE_NAME = "letfy.db";

type LegacyCatalog = { audios?: AudioItem[]; playlists?: PlaylistItem[] };

type TrackRow = {
  audio_id: string;
  video_id: string | null;
  title: string;
  artist: string | null;
  duration_seconds: number;
  thumbnail_url: string | null;
  local_uri: string | null;
  mime_type: string | null;
  file_size: number | null;
  file_name: string | null;
  status: AudioItem["status"];
  progress: number;
  error_message: string | null;
  job_id: string | null;
  created_at: string;
};

type PlaylistRow = {
  playlist_id: string;
  name: string;
  created_at: string;
};

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

function id(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function safeFileName(value: string) {
  return value.replace(/[^a-z0-9_-]/gi, "_");
}

function toAudioItem(row: TrackRow): AudioItem {
  return {
    audioId: row.audio_id,
    videoId: row.video_id || undefined,
    title: row.title,
    artist: row.artist || undefined,
    durationSeconds: row.duration_seconds || 0,
    thumbnailUrl: row.thumbnail_url || undefined,
    localUri: row.local_uri || undefined,
    mimeType: row.mime_type || undefined,
    fileSize: row.file_size ?? undefined,
    fileName: row.file_name || undefined,
    status: row.status,
    progress: row.progress || 0,
    errorMessage: row.error_message || undefined,
    jobId: row.job_id || undefined,
    createdAt: row.created_at,
  };
}

async function ensureMusicDirectory() {
  if (!MUSIC_DIRECTORY) throw new Error("O armazenamento local não está disponível.");
  const info = await FileSystem.getInfoAsync(MUSIC_DIRECTORY);
  if (!info.exists) await FileSystem.makeDirectoryAsync(MUSIC_DIRECTORY, { intermediates: true });
}

async function migrateLegacyCatalog(db: SQLite.SQLiteDatabase) {
  if ((await AsyncStorage.getItem(MIGRATION_KEY)) === "done") return;

  const raw = await AsyncStorage.getItem(LEGACY_CATALOG_KEY);
  if (raw) {
    try {
      const legacy = JSON.parse(raw) as LegacyCatalog;
      await db.withTransactionAsync(async () => {
        for (const audio of legacy.audios || []) {
          await db.runAsync(
            `INSERT OR IGNORE INTO tracks
              (audio_id, video_id, title, artist, duration_seconds, thumbnail_url, local_uri, mime_type,
               file_size, file_name, status, progress, error_message, job_id, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            audio.audioId,
            audio.videoId || null,
            audio.title,
            audio.artist || null,
            audio.durationSeconds || 0,
            audio.thumbnailUrl || null,
            audio.localUri || null,
            audio.mimeType || "audio/mpeg",
            audio.fileSize || null,
            audio.fileName || null,
            audio.status || "ready",
            audio.progress || (audio.status === "ready" ? 100 : 0),
            audio.errorMessage || null,
            audio.jobId || null,
            audio.createdAt || new Date().toISOString()
          );
        }

        for (const playlist of legacy.playlists || []) {
          await db.runAsync(
            "INSERT OR IGNORE INTO playlists (playlist_id, name, created_at) VALUES (?, ?, ?)",
            playlist.playlistId,
            playlist.name,
            playlist.createdAt || new Date().toISOString()
          );
          for (let index = 0; index < playlist.audioIds.length; index += 1) {
            await db.runAsync(
              "INSERT OR IGNORE INTO playlist_tracks (playlist_id, audio_id, position) VALUES (?, ?, ?)",
              playlist.playlistId,
              playlist.audioIds[index],
              index
            );
          }
        }
      });
    } catch (error) {
      // Preserve o catálogo e permita nova tentativa, inclusive após falhas de I/O.
      console.warn("Não foi possível migrar o catálogo legado.", error);
      return;
    }
  }

  await AsyncStorage.setItem(MIGRATION_KEY, "done");
}

async function openDatabase() {
  if (!databasePromise) {
    databasePromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DATABASE_NAME);
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS tracks (
          audio_id TEXT PRIMARY KEY NOT NULL,
          video_id TEXT UNIQUE,
          title TEXT NOT NULL,
          artist TEXT,
          duration_seconds INTEGER NOT NULL DEFAULT 0,
          thumbnail_url TEXT,
          local_uri TEXT,
          mime_type TEXT,
          file_size INTEGER,
          file_name TEXT,
          status TEXT NOT NULL,
          progress INTEGER NOT NULL DEFAULT 0,
          error_message TEXT,
          job_id TEXT,
          created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_tracks_status ON tracks(status);
        CREATE INDEX IF NOT EXISTS idx_tracks_job_id ON tracks(job_id);

        CREATE TABLE IF NOT EXISTS playlists (
          playlist_id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS playlist_tracks (
          playlist_id TEXT NOT NULL,
          audio_id TEXT NOT NULL,
          position INTEGER NOT NULL DEFAULT 0,
          PRIMARY KEY (playlist_id, audio_id),
          FOREIGN KEY (playlist_id) REFERENCES playlists(playlist_id) ON DELETE CASCADE,
          FOREIGN KEY (audio_id) REFERENCES tracks(audio_id) ON DELETE CASCADE
        );
      `);
      await ensureMusicDirectory();
      await migrateLegacyCatalog(db);
      return db;
    })().catch((error) => {
      databasePromise = null;
      throw error;
    });
  }
  return databasePromise;
}

async function getAudioByColumn(column: "audio_id" | "video_id" | "job_id", value: string) {
  const db = await openDatabase();
  const row = await db.getFirstAsync<TrackRow>(`SELECT * FROM tracks WHERE ${column} = ?`, value);
  return row ? toAudioItem(row) : null;
}

export const localLibrary = {
  async initialize() {
    await openDatabase();
  },

  async getAudios() {
    const db = await openDatabase();
    const rows = await db.getAllAsync<TrackRow>("SELECT * FROM tracks ORDER BY created_at DESC");
    return rows.map(toAudioItem);
  },

  async getAudio(audioId: string) {
    return getAudioByColumn("audio_id", audioId);
  },

  async getAudioByVideoId(videoId: string) {
    return getAudioByColumn("video_id", videoId);
  },

  async getAudioByJobId(jobId: string) {
    return getAudioByColumn("job_id", jobId);
  },

  async getPlaylists() {
    const db = await openDatabase();
    const rows = await db.getAllAsync<PlaylistRow>("SELECT * FROM playlists ORDER BY created_at ASC");
    const links = await db.getAllAsync<{ playlist_id: string; audio_id: string }>(
      "SELECT playlist_id, audio_id FROM playlist_tracks ORDER BY playlist_id, position ASC"
    );
    const audioIdsByPlaylist = new Map<string, string[]>();
    for (const link of links) {
      const items = audioIdsByPlaylist.get(link.playlist_id) || [];
      items.push(link.audio_id);
      audioIdsByPlaylist.set(link.playlist_id, items);
    }
    return rows.map<PlaylistItem>((row) => ({
      playlistId: row.playlist_id,
      name: row.name,
      audioIds: audioIdsByPlaylist.get(row.playlist_id) || [],
      createdAt: row.created_at,
    }));
  },

  async beginYoutubeDownload(result: YoutubeResult, jobId: string) {
    const db = await openDatabase();
    const existing = await this.getAudioByVideoId(result.videoId);
    const audioId = existing?.audioId || id("aud");
    const createdAt = existing?.createdAt || new Date().toISOString();
    await db.runAsync(
      `INSERT INTO tracks
        (audio_id, video_id, title, artist, duration_seconds, thumbnail_url, status, progress, job_id, created_at,
         local_uri, mime_type, file_size, file_name, error_message)
       VALUES (?, ?, ?, ?, ?, ?, 'queued', 0, ?, ?, NULL, NULL, NULL, NULL, NULL)
       ON CONFLICT(video_id) DO UPDATE SET
         title = excluded.title,
         artist = excluded.artist,
         duration_seconds = excluded.duration_seconds,
         thumbnail_url = excluded.thumbnail_url,
         status = 'queued',
         progress = 0,
         job_id = excluded.job_id,
         local_uri = NULL,
         mime_type = NULL,
         file_size = NULL,
         file_name = NULL,
         error_message = NULL`,
      audioId,
      result.videoId,
      result.title,
      result.channelTitle || "YouTube",
      result.durationSeconds || 0,
      result.thumbnailUrl || null,
      jobId,
      createdAt
    );
    return (await this.getAudioByVideoId(result.videoId))!;
  },

  async updateDownload(
    audioId: string,
    update: {
      status: AudioItem["status"];
      progress?: number;
      localUri?: string;
      fileName?: string;
      mimeType?: string;
      fileSize?: number;
      durationSeconds?: number;
      errorMessage?: string;
    }
  ) {
    const db = await openDatabase();
    await db.runAsync(
      `UPDATE tracks SET
        status = ?,
        progress = COALESCE(?, progress),
        local_uri = COALESCE(?, local_uri),
        file_name = COALESCE(?, file_name),
        mime_type = COALESCE(?, mime_type),
        file_size = COALESCE(?, file_size),
        duration_seconds = CASE WHEN COALESCE(?, 0) > 0 THEN ? ELSE duration_seconds END,
        error_message = ?
       WHERE audio_id = ?`,
      update.status,
      update.progress ?? null,
      update.localUri ?? null,
      update.fileName ?? null,
      update.mimeType ?? null,
      update.fileSize ?? null,
      update.durationSeconds ?? null,
      update.durationSeconds ?? null,
      update.errorMessage ?? null,
      audioId
    );
  },

  async downloadAudio(sourceUrl: string, title: string): Promise<AudioItem> {
    const url = sourceUrl.trim();
    if (!/^https?:\/\//i.test(url)) {
      throw new Error("Informe uma URL direta (http ou https) para um arquivo de áudio autorizado.");
    }
    await ensureMusicDirectory();
    const audioId = id("aud");
    const extension = /\.([a-z0-9]{2,5})(?:[?#]|$)/i.exec(url)?.[1]?.toLowerCase() || "mp3";
    const localUri = `${MUSIC_DIRECTORY}${safeFileName(audioId)}.${extension}`;
    const result = await FileSystem.downloadAsync(url, localUri);
    if (result.status < 200 || result.status >= 300) {
      await FileSystem.deleteAsync(localUri, { idempotent: true });
      throw new Error(`Download falhou (HTTP ${result.status}).`);
    }

    const info = await FileSystem.getInfoAsync(localUri);
    const db = await openDatabase();
    const item: AudioItem = {
      audioId,
      title: title.trim() || "Áudio sem título",
      durationSeconds: 0,
      localUri,
      fileName: localUri.split("/").at(-1),
      fileSize: info.exists && "size" in info ? info.size : undefined,
      mimeType: extension === "m4a" ? "audio/mp4" : "audio/mpeg",
      status: "ready",
      progress: 100,
      createdAt: new Date().toISOString(),
    };
    await db.runAsync(
      `INSERT INTO tracks
        (audio_id, title, duration_seconds, local_uri, mime_type, file_size, file_name, status, progress, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'ready', 100, ?)`,
      item.audioId,
      item.title,
      item.durationSeconds,
      item.localUri!,
      item.mimeType!,
      item.fileSize || null,
      item.fileName || null,
      item.createdAt!
    );
    return item;
  },

  async createPlaylist(name: string) {
    const cleanName = name.trim();
    if (!cleanName) throw new Error("Informe o nome da playlist.");
    const db = await openDatabase();
    const item: PlaylistItem = {
      playlistId: id("pl"),
      name: cleanName,
      audioIds: [],
      createdAt: new Date().toISOString(),
    };
    await db.runAsync(
      "INSERT INTO playlists (playlist_id, name, created_at) VALUES (?, ?, ?)",
      item.playlistId,
      item.name,
      item.createdAt!
    );
    return item;
  },

  async getPlaylist(playlistId: string) {
    const playlists = await this.getPlaylists();
    const item = playlists.find((playlist) => playlist.playlistId === playlistId);
    if (!item) throw new Error("Playlist não encontrada.");
    const audios = await this.getAudios();
    const byId = new Map(audios.map((audio) => [audio.audioId, audio]));
    return {
      item,
      audios: item.audioIds.map((audioId) => byId.get(audioId)).filter((audio): audio is AudioItem => Boolean(audio)),
    };
  },

  async updatePlaylist(playlistId: string, update: (playlist: PlaylistItem) => void) {
    const playlists = await this.getPlaylists();
    const playlist = playlists.find((item) => item.playlistId === playlistId);
    if (!playlist) throw new Error("Playlist não encontrada.");
    update(playlist);
    const db = await openDatabase();
    await db.withTransactionAsync(async () => {
      await db.runAsync("UPDATE playlists SET name = ? WHERE playlist_id = ?", playlist.name, playlistId);
      await db.runAsync("DELETE FROM playlist_tracks WHERE playlist_id = ?", playlistId);
      for (let index = 0; index < playlist.audioIds.length; index += 1) {
        await db.runAsync(
          "INSERT INTO playlist_tracks (playlist_id, audio_id, position) VALUES (?, ?, ?)",
          playlistId,
          playlist.audioIds[index],
          index
        );
      }
    });
    return playlist;
  },

  async deletePlaylist(playlistId: string) {
    const db = await openDatabase();
    await db.runAsync("DELETE FROM playlists WHERE playlist_id = ?", playlistId);
  },

  async deleteAudio(audioId: string) {
    const db = await openDatabase();
    const audio = await this.getAudio(audioId);
    if (!audio) return;
    if (audio.localUri) await FileSystem.deleteAsync(audio.localUri, { idempotent: true });
    await db.runAsync("DELETE FROM tracks WHERE audio_id = ?", audioId);
  },
};
