export const Cyberpunk = {
  bg: "#F7F8FC", bgElevated: "#FFFFFF", bgCard: "#FFFFFF", bgCardAlt: "#F0EEFA",
  border: "#E9EAF2", borderStrong: "#DCD8EF", text: "#202333", textDim: "#73788A",
  neon: "#7055D8", neonSoft: "#5941B7", neonCyan: "#7055D8", neonPink: "#7055D8",
  neonAmber: "#E7AA43", neonBlue: "#557EC9", danger: "#C24159",
} as const;
export function withAlpha(hex: string, alphaHex: string) { return `${hex}${alphaHex}`; }
