import { ActivityIndicator, Alert, FlatList, Text, View } from "react-native";
import { useState } from "react";
import { useRouter } from "expo-router";
import { useApp } from "@/providers/app-provider";
import { useAppearance } from "@/providers/appearance";
import { Cover, Heading, Icon, Label, Page, Search, s, TabsBar } from "@/components/minimal";
import { AudioItem, YoutubeResult } from "@/types/app";

export default function Discover() {
  const app = useApp();
  const router = useRouter();
  const { c } = useAppearance();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState(0);
  const [searched, setSearched] = useState(false);
  const jobs = app.audios.filter((a) => a.status !== "ready" && a.videoId);
  const results: (YoutubeResult | AudioItem)[] = tab ? jobs : app.youtubeResults;
  function submit() {
    if (!query.trim()) return;
    setTab(0);
    setSearched(true);
    void app.searchYoutube(query);
  }
  return <Page><View style={[s.body, { flex: 1 }]}>
    <Heading title="Buscar" action={<Icon name="tune" label="Configurações" onPress={() => router.push("/modal")} />} />
    <Search value={query} onChange={setQuery} placeholder="Música ou artista" submit={submit} />
    <TabsBar labels={["Músicas", "Downloads"]} selected={tab} choose={setTab} />
    {app.errorMessage && <Text accessibilityRole="alert" style={{ color: c.ink, marginBottom: 12 }}>{app.errorMessage}</Text>}
    {app.isSearchingYoutube && tab === 0 && <ActivityIndicator color={c.accent} />}
    <FlatList data={results} keyboardShouldPersistTaps="handled" keyExtractor={(item) => "audioId" in item ? item.audioId : item.videoId}
      ListEmptyComponent={!app.isSearchingYoutube && (tab !== 0 || searched) ? <Text style={{ color: c.muted }}>{tab ? "Sem downloads ativos" : "Nenhuma música encontrada"}</Text> : null}
      renderItem={({ item }) => {
        const audio = "audioId" in item ? item : app.audios.find((a) => a.videoId === item.videoId);
        const active = audio && audio.status !== "error" && audio.status !== "ready";
        const retry = () => {
          if (item.videoId) void app.downloadFromYoutube({ videoId: item.videoId, title: item.title, thumbnailUrl: item.thumbnailUrl, durationSeconds: item.durationSeconds, channelTitle: "artist" in item ? item.artist : "channelTitle" in item ? item.channelTitle : undefined }).catch(() => {});
        };
        return <View style={[s.line, { minHeight: 78 }]}>
          <Cover seed={item.title} uri={item.thumbnailUrl} size={66} />
          <View style={{ flex: 1 }}><Label>{item.title}</Label>
            {tab === 1 && <Text style={{ color: c.muted }}>{audio?.status === "error" ? audio.errorMessage || "Falha no download" : audio?.status === "queued" ? "Na fila" : `${audio?.progress ?? 0}%`}</Text>}
          </View>
          {audio?.status === "ready" ? <Icon name="check" label="Tocar música salva" onPress={() => void app.playAudio(audio.audioId, { type: "library" })} /> :
           active ? <Icon name="hourglass-bottom" label="Cancelar download" onPress={() => Alert.alert("Cancelar download?", undefined, [{ text: "Voltar" }, { text: "Cancelar download", onPress: () => void app.cancelDownload(audio.audioId).catch(() => {}) }])} /> :
           <Icon name={audio?.status === "error" ? "refresh" : "file-download"} label={audio?.status === "error" ? "Tentar de novo" : "Baixar"} onPress={retry} />}
          {tab === 1 && audio?.status === "error" && <Icon name="close" label="Dispensar falha" onPress={() => void app.deleteAudio(audio.audioId).catch(() => {})} />}
        </View>;
      }}
      contentContainerStyle={{ paddingBottom: 86 }}
    />
  </View></Page>;
}
