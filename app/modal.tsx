import { useEffect, useState } from "react";
import { readYoutubeKey, saveYoutubeKey } from "@/services/youtube-search";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Button, Heading, Icon, Page, s } from "@/components/minimal";
import { palettes, ThemeName, useAppearance } from "@/providers/appearance";

export default function Settings() {
  const router = useRouter();
  const { name, choose, c } = useAppearance();
  const [key, setKey] = useState("");
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  useEffect(() => {
    readYoutubeKey().then((stored) => {
      setKey(stored ?? "");
      setReady(true);
    }).catch(() => setStatus("Não foi possível ler a chave."));
  }, []);
  async function update(value: string) {
    setSaving(true);
    try {
      await saveYoutubeKey(value);
      setKey(value.trim());
      setStatus(value.trim() ? "Chave salva neste aparelho." : "Chave removida.");
    } catch {
      setStatus("Não foi possível salvar a alteração.");
    } finally {
      setSaving(false);
    }
  }
  return <Page><ScrollView contentContainerStyle={[s.body, { paddingBottom: 32 }]} keyboardShouldPersistTaps="handled">
    <Heading title="Configurações" before={<Icon name="arrow-back" label="Voltar" onPress={() => router.back()} />} />
    {(Object.keys(palettes) as ThemeName[]).map((theme) => {
      const swatch = palettes[theme];
      return <Pressable key={theme} accessibilityRole="radio" accessibilityState={{ checked: name === theme }} onPress={() => choose(theme)}
        style={[s.row, { backgroundColor: c.surface, padding: 14, borderRadius: 18, marginBottom: 14, minHeight: 76 }]}>
        <View style={{ width: 58, backgroundColor: swatch.bg, borderRadius: 10, padding: 9, gap: 5 }}>
          <View style={{ height: 7, borderRadius: 4, backgroundColor: swatch.accent }} />
          <View style={{ flexDirection: "row", gap: 4 }}>{[0, 1].map((n) => <View key={n} style={{ flex: 1, height: 16, borderRadius: 4, backgroundColor: swatch.soft }} />)}</View>
        </View>
        <Text style={{ flex: 1, color: c.ink, fontSize: 18, fontWeight: "700" }}>{theme}</Text>
        <Text accessible={false} style={{ fontSize: 22, color: c.accent }}>{name === theme ? "✓" : "○"}</Text>
      </Pressable>;
    })}
    <Text style={{ color: c.ink, fontSize: 20, fontWeight: "700", marginVertical: 14 }}>YouTube</Text>
    <TextInput accessibilityLabel="Chave da YouTube Data API" placeholder="Chave da YouTube Data API" placeholderTextColor={c.muted}
      value={key} editable={ready && !saving} onChangeText={(value) => { setKey(value); setStatus(""); }}
      secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="off" maxLength={256}
      style={{ color: c.ink, backgroundColor: c.soft, paddingHorizontal: 14, minHeight: 48, borderRadius: 12, marginBottom: 12 }} />
    <Button label="Salvar chave" disabled={!ready || saving || !key.trim()} onPress={() => void update(key)} />
    <Pressable accessibilityRole="button" disabled={!ready || saving} onPress={() => void update("")} style={{ paddingVertical: 14 }}>
      <Text style={{ color: c.ink }}>Remover chave</Text>
    </Pressable>
    {!!status && <Text accessibilityLiveRegion="polite" style={{ color: c.muted }}>{status}</Text>}
  </ScrollView></Page>;
}
