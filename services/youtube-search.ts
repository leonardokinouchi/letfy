import AsyncStorage from "@react-native-async-storage/async-storage";
import { YoutubeResult } from "@/types/app";

const keySlot = "letfy.youtube.apiKey";
export const readYoutubeKey = () => AsyncStorage.getItem(keySlot);
export async function saveYoutubeKey(value: string) {
  const key = value.trim();
  if (key) await AsyncStorage.setItem(keySlot, key);
  else await AsyncStorage.removeItem(keySlot);
}
const API_ROOT = "https://www.googleapis.com/youtube/v3";

function decodeHtml(value: string) {
  const named: Record<string, string> = {
    amp: "&",
    apos: "'",
    gt: ">",
    lt: "<",
    quot: '"',
  };

  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === "#") {
      const isHex = entity[1]?.toLowerCase() === "x";
      const codePoint = Number.parseInt(entity.slice(isHex ? 2 : 1), isHex ? 16 : 10);
      return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : match;
    }
    return named[entity.toLowerCase()] ?? match;
  });
}

function parseDuration(value?: string) {
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(value || "");
  if (!match) return 0;
  return Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0);
}

async function youtubeRequest<T>(path: string, params: Record<string, string>, apiKey: string): Promise<T> {
  const query = new URLSearchParams(params);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(`${API_ROOT}/${path}?${query}`, {
      signal: controller.signal,
      headers: { "x-goog-api-key": apiKey },
    });
    if (!response.ok) {
      if (response.status === 400 || response.status === 401 || response.status === 403) {
        throw new Error("Verifique a chave, a ativação da YouTube Data API v3 e a cota no Google Cloud.");
      }
      throw new Error("Não foi possível consultar o YouTube.");
    }
    return await response.json() as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function searchYoutube(query: string): Promise<YoutubeResult[]> {
  const apiKey = await readYoutubeKey();
  if (!apiKey) throw new Error("Adicione sua chave do YouTube em Configurações.");
  const searchPayload = await youtubeRequest<{ items?: any[] }>("search", {
    part: "snippet",
    type: "video",
    q: query,
    maxResults: "12",
    regionCode: "BR",
    relevanceLanguage: "pt",
    safeSearch: "moderate",
  }, apiKey);

  const searchItems = (searchPayload.items || []).filter((item) => item?.id?.videoId);
  const videoIds = searchItems.map((item) => item.id.videoId as string);
  if (videoIds.length === 0) return [];

  const detailsPayload = await youtubeRequest<{ items?: any[] }>("videos", {
    part: "contentDetails,status",
    id: videoIds.join(","),
  }, apiKey);
  const detailsById = new Map(
    (detailsPayload.items || []).map((item) => [
      item.id as string,
      {
        durationSeconds: parseDuration(item.contentDetails?.duration),
        embeddable: item.status?.embeddable !== false,
      },
    ])
  );

  return searchItems
    .filter((item) => detailsById.get(item.id.videoId)?.embeddable !== false)
    .map((item) => ({
      videoId: item.id.videoId,
      title: decodeHtml(item.snippet?.title || "Sem título"),
      channelTitle: decodeHtml(item.snippet?.channelTitle || ""),
      thumbnailUrl: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url,
      durationSeconds: detailsById.get(item.id.videoId)?.durationSeconds || 0,
    }));
}
