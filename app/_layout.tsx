import { ThemeProvider, DefaultTheme, DarkTheme } from "@react-navigation/native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import "react-native-reanimated";
import { Image, Text, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { MiniPlayer } from "@/components/mini-player";
import { AppProvider, useApp } from "@/providers/app-provider";
import { AppearanceProvider, useAppearance } from "@/providers/appearance";

export const unstable_settings = { anchor: "(tabs)" };

function AppLayout() {
  const { name, c, ready } = useAppearance();
  const { isBootstrapping } = useApp();
  const base = name === "Escuro" ? DarkTheme : DefaultTheme;
  const theme = { ...base, colors: { ...base.colors, primary: c.accent, background: c.bg, card: c.surface, text: c.ink, border: c.soft } };
  return <ThemeProvider value={theme}>
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} />
    <MiniPlayer />
    <StatusBar style={name === "Escuro" ? "light" : "dark"} />
    {(!ready || isBootstrapping) && <View accessibilityLabel="Carregando Letfy" style={{ position: "absolute", inset: 0, backgroundColor: c.bg, alignItems: "center", justifyContent: "center", gap: 0 }}>
      <Image source={require("../assets/images/letfy-adaptive.png")} style={{ width: 184, height: 184, resizeMode: "contain", tintColor: c.accent }} />
      <Text style={{ color: c.accent, fontSize: 25, fontWeight: "600", marginTop: -36 }}>letfy</Text>
    </View>}
  </ThemeProvider>;
}

export default function RootLayout() {
  return <SafeAreaProvider><AppearanceProvider><AppProvider><AppLayout /></AppProvider></AppearanceProvider></SafeAreaProvider>;
}
