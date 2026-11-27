import { Platform, StatusBar } from "react-native";

export const TAB_BAR_BASE_HEIGHT = 58;
export const MINI_PLAYER_ESTIMATED_HEIGHT = 164;

export function getSafeBottomInset(insetsBottom: number) {
  return Math.max(insetsBottom, Platform.OS === "android" ? 12 : 0);
}

export function getTopInset(insetsTop: number) {
  const androidStatusBar = Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) : 0;
  return Math.max(insetsTop, androidStatusBar) + 8;
}

export function getTabBarHeight(insetsBottom: number) {
  return TAB_BAR_BASE_HEIGHT + getSafeBottomInset(insetsBottom);
}

export function getMiniPlayerBottomOffset(hasTabBar: boolean, insetsBottom: number) {
  const safeBottom = getSafeBottomInset(insetsBottom);
  return hasTabBar ? getTabBarHeight(insetsBottom) + 10 : safeBottom + 12;
}

export function getScrollBottomSpacer(hasTabBar: boolean, insetsBottom: number) {
  return getMiniPlayerBottomOffset(hasTabBar, insetsBottom) + MINI_PLAYER_ESTIMATED_HEIGHT;
}
