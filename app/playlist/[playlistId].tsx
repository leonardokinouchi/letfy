import { useState } from "react";
import { Alert, FlatList, Modal, Pressable, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useApp } from "@/providers/app-provider";
import { useAppearance } from "@/providers/appearance";
import { Button, Cover, Heading, Icon, Label, Page, Search, s } from "@/components/minimal";
import { duration } from "@/components/music-ui";

export default function Playlist() {
  const { playlistId } = useLocalSearchParams<{ playlistId: string }>();
  const router = useRouter();
  const app = useApp();
  const { c } = useAppearance();
  const [picker, setPicker] = useState(false);
  const [pending, setPending] = useState(false);
  const [query, setQuery] = useState("");
  const playlist = app.playlists.find((p) => p.playlistId === playlistId);
  const ready = app.audios.filter((a) => a.status === "ready");
  const byId = new Map(ready.map((a) => [a.audioId, a]));
  const tracks = (playlist?.audioIds ?? []).flatMap((id) => { const item = byId.get(id); return item ? [item] : []; });
  const back = () => router.canGoBack() ? router.back() : router.replace("/library");
  const play = (id: string) => void app.playAudio(id, { type: "playlist", playlistId });
  function options() {
    Alert.alert(playlist?.name ?? "Playlist", undefined, [{ text: "Cancelar" }, { text: "Excluir playlist", style: "destructive", onPress: () => {
      Alert.alert("Excluir playlist?", "As músicas ficam na biblioteca.", [{ text: "Cancelar" }, { text: "Excluir", style: "destructive", onPress: () => void app.deletePlaylist(playlistId).then(back).catch(() => {}) }]);
    } }]);
  }
  return <Page><View style={[s.body, { flex: 1 }]}>
    <Heading title="" before={<Icon name="arrow-back" label="Voltar" onPress={back} />} action={playlist && <Icon name="more-horiz" label="Opções da playlist" onPress={options} />} />
    <View style={[s.row, { marginBottom: 24 }]}>
      <Cover size={126} seed={playlist?.name ?? ""} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 25, fontWeight: "800", color: c.ink, marginBottom: 8 }}>{playlist?.name ?? "Playlist"}</Text>
        {playlist && <View style={s.row}>
          {!!tracks.length && <Icon name="play-arrow" filled label="Tocar playlist" onPress={() => play(tracks[0].audioId)} />}
          <Icon name="add" label="Adicionar músicas" onPress={() => { setQuery(""); setPicker(true); }} />
        </View>}
      </View>
    </View>
    {app.errorMessage && <Text style={{ color: c.ink }}>{app.errorMessage}</Text>}
    <FlatList data={tracks} keyExtractor={(a) => a.audioId} contentContainerStyle={{ paddingBottom: 96 }}
      ListEmptyComponent={<Text style={{ color: c.muted }}>{playlist ? "Nenhuma música" : "Playlist indisponível"}</Text>}
      renderItem={({ item, index }) => <Pressable accessibilityRole="button" accessibilityHint="Toque e segure para remover da playlist" onPress={() => play(item.audioId)} onLongPress={() => Alert.alert("Remover da playlist?", item.title, [{ text: "Cancelar" }, { text: "Remover", onPress: () => void app.removeAudioFromPlaylist(playlistId, item.audioId) }])} style={s.line}>
        <Text style={{ width: 24, color: c.muted }}>{index+1}</Text><View style={{ flex: 1 }}><Label>{item.title}</Label></View><Text style={{ color: c.muted }}>{duration(item.durationSeconds)}</Text>
      </Pressable>} />
  </View>
  <Modal visible={picker} animationType="slide" onRequestClose={() => setPicker(false)}>
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}><View style={[s.body, { paddingBottom: 16, flex: 1 }]}>
      <Heading title="Adicionar" before={<Icon name="arrow-back" label="Voltar" onPress={() => setPicker(false)} />} />
      <Search value={query} onChange={setQuery} />
      {app.errorMessage && <Text style={{ color: c.ink }}>{app.errorMessage}</Text>}
      <FlatList data={ready.filter((a) => a.title.toLowerCase().includes(query.trim().toLowerCase()))} keyExtractor={(a) => a.audioId} keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Text style={{ color: c.muted }}>Nenhuma música</Text>}
        renderItem={({ item }) => {
          const added = playlist?.audioIds.includes(item.audioId);
          return <Pressable accessibilityRole="button" accessibilityLabel={added ? `${item.title}, adicionada` : `Adicionar ${item.title}`} disabled={pending || added} style={s.line} onPress={async () => {
            setPending(true);
            try { await app.addAudioToPlaylist(playlistId, item.audioId); } finally { setPending(false); }
          }}><Cover seed={item.title} uri={item.thumbnailUrl} size={48} /><View style={{ flex: 1 }}><Label>{item.title}</Label></View><Text style={{ color: c.ink, fontSize: 23 }}>{added ? "✓" : "+"}</Text></Pressable>;
        }} />
      <Button label="Concluir" onPress={() => setPicker(false)} />
    </View></SafeAreaView>
  </Modal></Page>;
}
