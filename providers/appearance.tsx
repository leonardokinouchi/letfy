import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, ReactNode, useContext, useEffect, useState } from "react";

export const palettes = {
  Claro: { bg: "#F7F8F5", surface: "#FFFFFF", soft: "#E8EBE3", ink: "#242724", muted: "#6C716A", accent: "#242724", onAccent: "#FFFFFF" },
  Escuro: { bg: "#151815", surface: "#202420", soft: "#303730", ink: "#F2F4ED", muted: "#A7AEA1", accent: "#DDE5D2", onAccent: "#151815" },
  Natureza: { bg: "#F1F4EB", surface: "#FAFCF5", soft: "#E0E8D7", ink: "#26382B", muted: "#63725F", accent: "#46634B", onAccent: "#FFFFFF" },
};
export type ThemeName = keyof typeof palettes;
const key = "letfy.appearance";
const Appearance = createContext({ name: "Claro" as ThemeName, choose: (_: ThemeName) => {}, ready: false });

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [name, setName] = useState<ThemeName>("Claro");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(key).then((value) => {
      if (value && Object.hasOwn(palettes, value)) setName(value as ThemeName);
    }).catch(console.warn).finally(() => setReady(true));
  }, []);
  function choose(value: ThemeName) {
    setName(value);
    void AsyncStorage.setItem(key, value).catch(console.warn);
  }
  return <Appearance.Provider value={{ name, choose, ready }}>{children}</Appearance.Provider>;
}
export function useAppearance() {
  const state = useContext(Appearance);
  return { ...state, c: palettes[state.name] };
}
