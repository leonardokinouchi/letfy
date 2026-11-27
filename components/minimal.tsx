import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { ReactNode } from "react";
import { Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppearance } from "@/providers/appearance";

export const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  body: { paddingHorizontal: 24, paddingTop: 12 },
  header: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 14 },
  title: { fontSize: 30, fontWeight: "800", letterSpacing: -0.9, flex: 1 },
  icon: { minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center" },
  line: { minHeight: 64, flexDirection: "row", gap: 12, alignItems: "center" },
});
type Glyph = React.ComponentProps<typeof MaterialIcons>["name"];
export function Icon({ name, label, onPress, filled, selected }: { name: Glyph; label: string; onPress: () => void; filled?: boolean; selected?: boolean }) {
  const { c } = useAppearance();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} onPress={onPress} style={[s.icon, filled && { backgroundColor: c.accent, borderRadius: 30 }]}>
    <MaterialIcons name={name} size={24} color={filled ? c.onAccent : c.ink} />
    {selected && <View style={{ position: "absolute", bottom: 2, width: 5, height: 5, borderRadius: 3, backgroundColor: c.accent }} />}
  </Pressable>;
}
export function Page({ children }: { children: ReactNode }) {
  const { c } = useAppearance();
  const { top } = useSafeAreaInsets();
  return <View style={{ flex: 1, paddingTop: top, backgroundColor: c.bg }}>{children}</View>;
}
export function Heading({ title, before, action }: { title: string; before?: ReactNode; action?: ReactNode }) {
  const { c } = useAppearance();
  return <View style={s.header}>{before}<Text accessibilityRole="header" style={[s.title, { color: c.ink }]}>{title}</Text>{action}</View>;
}
export function Search({ value, onChange, submit, placeholder = "Buscar" }: { value: string; onChange: (v: string) => void; submit?: () => void; placeholder?: string }) {
  const { c } = useAppearance();
  return <View style={[s.row, { minHeight: 50, borderRadius: 25, backgroundColor: c.soft, paddingHorizontal: 14, marginBottom: 12 }]}>
    <MaterialIcons name="search" size={22} color={c.ink} />
    <TextInput accessibilityLabel={placeholder} placeholder={placeholder} placeholderTextColor={c.muted} value={value} onChangeText={onChange} onSubmitEditing={submit} returnKeyType="search" style={{ flex: 1, color: c.ink, minHeight: 48 }} />
    {submit && <Icon name="arrow-forward" label="Pesquisar" onPress={submit} />}
  </View>;
}
export function TabsBar({ labels, selected, choose }: { labels: string[]; selected: number; choose: (i: number) => void }) {
  const { c } = useAppearance();
  return <View style={[s.row, { gap: 24, marginBottom: 16 }]}>{labels.map((label, i) => <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: i === selected }} onPress={() => choose(i)} style={{ minHeight: 48, justifyContent: "center", borderBottomWidth: 2, borderColor: selected === i ? c.ink : "transparent" }}><Text style={{ color: selected === i ? c.ink : c.muted, fontWeight: "600" }}>{label}</Text></Pressable>)}</View>;
}
const covers = [require("../assets/images/cover-a.png"), require("../assets/images/cover-b.png"), require("../assets/images/cover-c.png"), require("../assets/images/cover-d.png")];
export function Cover({ uri, seed, size }: { uri?: string; seed: string; size?: number }) {
  const [a, b] = [seed.charCodeAt(0) || 0, seed.charCodeAt(seed.length - 1) || 0];
  return <Image source={uri ? { uri } : covers[(a+b)%4]} defaultSource={covers[(a+b)%4]} style={{ width: size ?? "100%", aspectRatio: 1, borderRadius: size && size < 70 ? 10 : 18 }} />;
}
export function Label({ children }: { children: ReactNode }) {
  const { c } = useAppearance();
  return <Text numberOfLines={2} style={{ color: c.ink, fontSize: 16, flexShrink: 1 }}>{children}</Text>;
}
export function Button({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const { c } = useAppearance();
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={{ minHeight: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: c.accent, opacity: disabled ? 0.45 : 1 }}><Text style={{ color: c.onAccent, fontWeight: "700" }}>{label}</Text></Pressable>;
}
