import { useState } from "react";
import { Alert, FlatList, KeyboardAvoidingView, Modal, Pressable, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "@/providers/app-provider";
import { useAppearance } from "@/providers/appearance";
import { Button, Cover, Heading, Icon, Label, Page, Search, s, TabsBar } from "@/components/minimal";

export default function Library() {
  const app = useApp();
  const { c } = useAppearance();
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const [tab, setTab] = useState(0);
  const [query, setQuery] = useState("");
  const [sheet, setSheet] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const songs = app.audios.filter((a) => a.status === "ready");
  const filtered = songs.filter((a) => (a.title + " " + (a.artist ?? "")).toLowerCase().includes(query.trim().toLowerCase()));
  async function create() {
    if (saving || !name.trim()) return;
    setSaving(true);
    try {
      if (await app.createPlaylist(name)) {
        setSheet(false);
        setName("");
        setTab(1);
      }
    } finally { setSaving(false); }
  }
  return <Page><View style={[s.body, { flex: 1 }]}>
    <Heading title="Biblioteca" action={<Icon name="add" label="Nova playlist" onPress={() => setSheet(true)} />} />
    <TabsBar labels={["Músicas", "Playlists"]} selected={tab} choose={setTab} />
    {app.errorMessage && <Text accessibilityRole="alert" style={{ color: c.ink }}>{app.errorMessage}</Text>}
    {tab === 0 ? <>
      <Search value={query} onChange={setQuery} />
      {!!songs.length && <View style={s.row}>
        <Icon name="play-arrow" label="Ouvir tudo" onPress={() => void app.playAudio(songs[0].audioId, { type: "library" }, "em_ordem")} />
        <Icon name="shuffle" label="Ouvir em ordem aleatória" onPress={() => void app.playAudio(songs[Math.floor(Math.random()*songs.length)].audioId, { type: "library" }, "aleatorio")} />
      </View>}
      <FlatList data={filtered} keyExtractor={(a) => a.audioId} contentContainerStyle={{ paddingBottom: 86 }} keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Text style={{ color: c.muted }}>{query ? "Nenhum resultado" : "Nenhuma música salva"}</Text>}
        renderItem={({ item }) => <View style={s.line}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Tocar ${item.title}`} style={[s.line, { flex: 1 }]} onPress={() => void app.playAudio(item.audioId, { type: "library" })}><Cover uri={item.thumbnailUrl} seed={item.title} size={48} /><Label>{item.title}</Label></Pressable>
          <Icon name="more-horiz" label={`Opções de ${item.title}`} onPress={() => Alert.alert("Excluir música?", item.title, [{ text: "Cancelar" }, { text: "Excluir", style: "destructive", onPress: () => void app.deleteAudio(item.audioId).catch(() => Alert.alert("Falha ao excluir")) }])} />
        </View>} />
    </> : <FlatList data={app.playlists} numColumns={2} keyExtractor={(p) => p.playlistId} columnWrapperStyle={{ gap: 18 }} contentContainerStyle={{ paddingBottom: 86 }}
      ListEmptyComponent={<Text style={{ color: c.muted }}>Nenhuma playlist</Text>}
      renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/playlist/[playlistId]", params: { playlistId: item.playlistId } })} style={{ width: "47%", marginBottom: 20, gap: 7 }}>
        <Cover seed={item.name} /><Label>{item.name}</Label>
      </Pressable>} />}
  </View>
    <Modal transparent visible={sheet} animationType="slide" onRequestClose={() => setSheet(false)}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "#0007" }}>
        <Pressable style={{ flex: 1 }} onPress={() => setSheet(false)} accessibilityLabel="Fechar" />
        <View style={{ padding: 24, paddingBottom: Math.max(bottom, 24), gap: 14, backgroundColor: c.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
          <Heading title="Nova playlist" action={<Icon name="close" label="Fechar" onPress={() => setSheet(false)} />} />
          <TextInput value={name} onChangeText={setName} accessibilityLabel="Nome da playlist" placeholder="Nome da playlist" placeholderTextColor={c.muted} maxLength={100} onSubmitEditing={() => void create()} style={{ color: c.ink, backgroundColor: c.soft, minHeight: 48, paddingHorizontal: 14, borderRadius: 12 }} />
          {app.errorMessage && <Text style={{ color: c.ink }}>{app.errorMessage}</Text>}
          <Button label={saving ? "Criando…" : "Criar"} disabled={saving || !name.trim()} onPress={() => void create()} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  </Page>;
}
