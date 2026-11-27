import { useState } from "react";
import { FlatList, Modal, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { usePathname } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp, usePlayer } from "@/providers/app-provider";
import { useAppearance } from "@/providers/appearance";
import { Cover, Heading, Icon, Label, s } from "@/components/minimal";
import { duration } from "@/components/music-ui";
import { getMiniPlayerBottomOffset } from "@/constants/layout";

export function MiniPlayer() {
  const app = useApp();
  const player = usePlayer();
  const { c } = useAppearance();
  const path = usePathname();
  const { bottom } = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [screen, setScreen] = useState<"mini" | "player" | "queue">("mini");
  const [rail, setRail] = useState(1);
  const audio = app.audios.find((a) => a.audioId === player.currentAudioId);
  if (!audio) return null;
  const total = player.durationMs || audio.durationSeconds * 1000;
  const progress = total ? Math.min(1, Math.max(0, player.positionMs / total)) : 0;
  const toggle = () => void (player.isPlaying ? app.pause() : app.resume());
  const playIcon = player.isPlaying ? "pause" : "play-arrow";
  const playLabel = player.isPlaying ? "Pausar" : "Tocar";
  const repeatLabel = { off: "Sem repetição", track: "Repetir faixa", playlist: "Repetir lista" }[player.repeatMode];
  const byId = new Map(app.audios.map((a) => [a.audioId, a]));
  const upcoming = player.queueIds.flatMap((id, i) => {
    const item = byId.get(id);
    return item && i > player.currentIndex ? [{ item, i }] : [];
  });
  const seek = (ratio: number) => void app.seek(Math.max(0, Math.min(1, ratio)) * total);
  const coverSize = Math.min(width - 48, height * 0.44, 440);
  return <>
    {path !== "/modal" && <View style={[s.row, { position: "absolute", left: 16, right: 16, bottom: getMiniPlayerBottomOffset(path === "/" || path === "/library", bottom), padding: 7, gap: 2, backgroundColor: c.soft, borderRadius: 19 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Expandir player, ${audio.title}`} onPress={() => setScreen("player")} style={[s.row, { flex: 1, paddingLeft: 4 }]}>
        <Cover uri={audio.thumbnailUrl} seed={audio.title} size={46} />
        <View style={{ gap: 6, flex: 1 }}><Text numberOfLines={1} style={{ color: c.ink, fontWeight: "600" }}>{audio.title}</Text>
          <View style={{ height: 3, backgroundColor: c.surface, borderRadius: 2 }}><View style={{ height: 3, width: `${progress*100}%`, backgroundColor: c.accent, borderRadius: 2 }} /></View>
        </View>
      </Pressable>
      <Icon name={playIcon} label={playLabel} onPress={toggle} />
      <Icon name="skip-next" label="Próxima faixa" onPress={() => void app.next()} />
    </View>}
    <Modal visible={screen !== "mini"} animationType="slide" onRequestClose={() => setScreen(screen === "queue" ? "player" : "mini")}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        {screen === "queue" ? <View style={[s.body, { flex: 1 }]}>
          <Heading title="Fila" before={<Icon name="arrow-back" label="Voltar" onPress={() => setScreen("player")} />} />
          <View style={[s.line, { backgroundColor: c.soft, borderRadius: 16, padding: 10, marginBottom: 14 }]}>
            <Cover seed={audio.title} uri={audio.thumbnailUrl} size={54} /><View style={{ flex: 1 }}><Label>{audio.title}</Label></View><Text accessibilityLabel="Faixa atual" style={{ color: c.ink }}>▂▅▃</Text>
          </View>
          <FlatList data={upcoming} keyExtractor={({ i }) => String(i)} ListEmptyComponent={<Text style={{ color: c.muted }}>Fim da fila</Text>}
            renderItem={({ item: { item, i }, index }) => <View style={s.line}><Text style={{ color: c.muted }}>{index + 1}</Text><Cover seed={item.title} uri={item.thumbnailUrl} size={46} /><View style={{ flex: 1 }}><Label>{item.title}</Label></View><Icon name="play-arrow" label={`Tocar ${item.title}`} onPress={() => void app.playQueueIndex(i)} /></View>} />
        </View> : <ScrollView contentContainerStyle={[s.body, { paddingBottom: 16, gap: 12 }]}>
          <View style={[s.row, { justifyContent: "space-between" }]}>
            <Icon name="keyboard-arrow-down" label="Recolher player" onPress={() => setScreen("mini")} />
            <Icon name="stop" label="Encerrar reprodução" onPress={() => { setScreen("mini"); void app.stop(); }} />
          </View>
          <View style={{ alignSelf: "center", marginVertical: 8 }}><Cover seed={audio.title} uri={audio.thumbnailUrl} size={coverSize} /></View>
          <Text numberOfLines={2} style={{ color: c.ink, fontSize: 29, fontWeight: "800" }}>{audio.title}</Text>
          {!!audio.artist && <Text numberOfLines={1} style={{ color: c.muted }}>{audio.artist}</Text>}
          <Pressable accessibilityRole="adjustable" accessibilityLabel="Posição da música" accessibilityValue={{ text: duration(player.positionMs / 1000) }}
            accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
            onAccessibilityAction={(event) => seek(total ? (player.positionMs + (event.nativeEvent.actionName === "increment" ? 15000 : -15000)) / total : 0)}
            onLayout={(event) => setRail(event.nativeEvent.layout.width)} onPress={(event) => seek(event.nativeEvent.locationX / rail)} style={{ minHeight: 34, justifyContent: "center" }}>
            <View pointerEvents="none" style={{ height: 4, backgroundColor: c.soft, borderRadius: 2 }}><View style={{ width: `${progress*100}%`, height: 4, backgroundColor: c.accent, borderRadius: 2 }} /></View>
          </Pressable>
          <View style={[s.row, { justifyContent: "space-between", marginTop: -12 }]}><Text style={{ color: c.muted }}>{duration(player.positionMs / 1000)}</Text><Text style={{ color: c.muted }}>{duration(total / 1000)}</Text></View>
          <View style={[s.row, { justifyContent: "space-between", gap: 0 }]}>
            <Icon name="shuffle" label="Aleatório" selected={player.mode === "aleatorio"} onPress={() => app.setPlayerMode(player.mode === "aleatorio" ? "em_ordem" : "aleatorio")} />
            <Icon name="skip-previous" label="Anterior" onPress={() => void app.previous()} />
            <View style={{ padding: 7, backgroundColor: c.accent, borderRadius: 40 }}><Icon name={playIcon} label={playLabel} onPress={toggle} filled /></View>
            <Icon name="skip-next" label="Próxima" onPress={() => void app.next()} />
            <Icon name={player.repeatMode === "track" ? "repeat-one" : "repeat"} label={repeatLabel} selected={player.repeatMode !== "off"} onPress={app.cycleRepeatMode} />
          </View>
          <View style={{ alignSelf: "center" }}><Icon name="queue-music" label="Fila" onPress={() => setScreen("queue")} /></View>
        </ScrollView>}
      </SafeAreaView>
    </Modal>
  </>;
}
