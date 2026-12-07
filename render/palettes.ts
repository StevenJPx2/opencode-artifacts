// The palette families and the schemes each has. Their colours are CSS: site/src/styles/palettes.css.
export const FAMILIES = {
  gruvbox: { label: "Gruvbox", modes: ["dark", "light"] },
  catppuccin: { label: "Catppuccin", modes: ["dark", "light"] },
  "tokyo-night": { label: "Tokyo Night", modes: ["dark"] },
} as const satisfies Record<string, { label: string; modes: readonly ("dark" | "light")[] }>
