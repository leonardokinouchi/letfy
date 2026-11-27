import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import React, { memo } from "react";
import { Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Cyberpunk as C } from "@/constants/cyberpunk";
import { AudioItem } from "@/types/app";

export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { paddingHorizontal: 22, paddingBottom: 24 },
  eyebrow: { color: C.neon, fontSize: 11, fontWeight: "700", letterSpacing: 2, marginBottom: 9 },
  title: { color: C.text, fontSize: 32, fontWeight: "800", letterSpacing: -1 },
  subtitle: { color: C.textDim, fontSize: 14, lineHeight: 21, marginTop: 6 },
  section: { color: C.text, fontSize: 19, fontWeight: "700", letterSpacing: -0.4, marginTop: 28, marginBottom: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  card: { backgroundColor: C.bgCard, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: C.border },
  primary: { backgroundColor: C.neon, borderRadius: 14, minHeight: 48, paddingHorizontal: 18, justifyContent: "center", alignItems: "center", flexDirection: "row", gap: 8 },
  primaryText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  input: { backgroundColor: C.bgCard, borderWidth: 1, borderColor: C.border, borderRadius: 14, color: C.text, minHeight: 50, paddingHorizontal: 16, fontSize: 14 },
  error: { backgroundColor: "#FFF0F2", borderRadius: 14, padding: 14, marginTop: 16 },
  errorText: { color: C.danger, fontSize: 13, lineHeight: 19 },
  chip: { backgroundColor: C.bgCard, borderColor: C.border, borderWidth: 1, paddingHorizontal: 16, minHeight: 42, borderRadius: 22, justifyContent: "center" },
  chipActive: { backgroundColor: C.neon, borderColor: C.neon },
  chipText: { color: C.textDim, fontSize: 13, fontWeight: "600" },
  link: { color: C.neon, fontSize: 14, fontWeight: "600" },
});
export function duration(seconds: number) {
  const value = Math.max(0, Math.floor(seconds));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
}
export function SearchField({ value, onChangeText, placeholder, onSubmit }: { value: string; onChangeText: (value: string) => void; placeholder: string; onSubmit?: () => void }) {
  return <View style={styles.search}><MaterialIcons name="search" size={22} color={C.textDim} /><TextInput accessibilityLabel={placeholder} value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={C.textDim} style={styles.searchInput} autoCapitalize="none" returnKeyType={onSubmit ? "search" : "done"} onSubmitEditing={onSubmit} />{value ? <Pressable accessibilityLabel="Limpar busca" onPress={() => onChangeText("")} hitSlop={10}><MaterialIcons name="close" size={18} color={C.textDim} /></Pressable> : null}</View>;
}
export function EmptyState({ title, detail, icon = "music-note" }: { title: string; detail: string; icon?: React.ComponentProps<typeof MaterialIcons>["name"] }) {
  return <View style={styles.empty}><View style={styles.emptyIcon}><MaterialIcons name={icon} size={30} color={C.neon} /></View><Text style={styles.emptyTitle}>{title}</Text><Text style={styles.emptyDetail}>{detail}</Text></View>;
}
export const SongRow = memo(function SongRow({ item, onPlay, onMore, moreLabel = "Opções da música" }: { item: AudioItem; onPlay: () => void; onMore?: () => void; moreLabel?: string }) {
  return <View style={styles.song}><Pressable onPress={onPlay} accessibilityLabel={`Tocar ${item.title}`} accessibilityRole="button" style={styles.songMain}>{item.thumbnailUrl ? <Image source={{ uri: item.thumbnailUrl }} style={styles.artwork} /> : <View style={[styles.artwork, styles.artworkEmpty]}><MaterialIcons name="music-note" size={24} color={C.neon} /></View>}<View style={{ flex: 1 }}><Text style={styles.songTitle} numberOfLines={1}>{item.title}</Text><Text style={styles.songSubtitle} numberOfLines={1}>{item.artist || "Áudio local"} · {duration(item.durationSeconds)}</Text></View><MaterialIcons name="play-arrow" size={26} color={C.neon} /></Pressable>{onMore ? <Pressable onPress={onMore} accessibilityLabel={moreLabel} style={styles.more}><MaterialIcons name="more-horiz" size={24} color={C.textDim} /></Pressable> : null}</View>;
});
const styles = StyleSheet.create({
  search: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, backgroundColor: C.bgCard, borderWidth: 1, borderColor: C.border, borderRadius: 16, minHeight: 52 },
  searchInput: { flex: 1, color: C.text, fontSize: 14, minHeight: 50 },
  empty: { paddingVertical: 32, paddingHorizontal: 22, alignItems: "center", gap: 10 },
  emptyIcon: { width: 64, height: 64, borderRadius: 22, backgroundColor: C.bgCardAlt, alignItems: "center", justifyContent: "center", marginBottom: 6 },
  emptyTitle: { color: C.text, fontWeight: "700", fontSize: 17 },
  emptyDetail: { color: C.textDim, textAlign: "center", lineHeight: 21, fontSize: 13 },
  song: { flexDirection: "row", alignItems: "center", backgroundColor: C.bgCard, borderRadius: 16, marginBottom: 8, borderWidth: 1, borderColor: C.border, paddingRight: 4 },
  songMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, padding: 12, minHeight: 78 },
  artwork: { width: 50, height: 50, borderRadius: 12 },
  artworkEmpty: { backgroundColor: C.bgCardAlt, alignItems: "center", justifyContent: "center" },
  songTitle: { color: C.text, fontSize: 14, fontWeight: "600" },
  songSubtitle: { color: C.textDim, fontSize: 12, marginTop: 5 },
  more: { minWidth: 44, minHeight: 48, alignItems: "center", justifyContent: "center" },
});
