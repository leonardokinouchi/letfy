import { Tabs } from "expo-router";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HapticTab } from "@/components/haptic-tab";
import { useAppearance } from "@/providers/appearance";
import { getSafeBottomInset, getTabBarHeight } from "@/constants/layout";
export default function TabLayout() {
  const { c } = useAppearance();
  const { bottom } = useSafeAreaInsets();
  return <Tabs screenOptions={{ headerShown: false, tabBarButton: HapticTab, tabBarActiveTintColor: c.ink, tabBarInactiveTintColor: c.muted,
    sceneStyle: { backgroundColor: c.bg }, tabBarStyle: { backgroundColor: c.bg, borderTopWidth: 0, elevation: 0, height: getTabBarHeight(bottom), paddingBottom: getSafeBottomInset(bottom), paddingTop: 7 } }}>
    <Tabs.Screen name="index" options={{ title: "Buscar", tabBarIcon: ({ color }) => <MaterialIcons name="search" size={25} color={color} /> }} />
    <Tabs.Screen name="library" options={{ title: "Biblioteca", tabBarIcon: ({ color }) => <MaterialIcons name="library-music" size={25} color={color} /> }} />
  </Tabs>;
}
