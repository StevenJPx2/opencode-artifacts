import type { Palette } from "./theme.ts"

// Official colours of each family, assigned to the roles in Palette. Sources:
// gruvbox (WebTUI), catppuccin.com/palette, github.com/folke/tokyonight.nvim.

const GRUVBOX_DARK: Palette = {
  bg: "#282828",
  surface: "#3c3836",
  border: "#504945",
  borderStrong: "#665c54",
  fg: "#ebdbb2",
  fgStrong: "#fbf1c7",
  muted: "#a89984",
  heading: "#b8bb26",
  link: "#83a598",
  linkHover: "#8ec07c",
  code: "#fe8019",
  accent: "#b8bb26",
  line: "#83a598",
  danger: "#fb4934",
}

const GRUVBOX_LIGHT: Palette = {
  bg: "#fbf1c7",
  surface: "#ebdbb2",
  border: "#d5c4a1",
  borderStrong: "#bdae93",
  fg: "#3c3836",
  fgStrong: "#282828",
  muted: "#7c6f64",
  heading: "#79740e",
  link: "#076678",
  linkHover: "#427b58",
  code: "#af3a03",
  accent: "#79740e",
  line: "#076678",
  danger: "#9d0006",
}

const CATPPUCCIN_MOCHA: Palette = {
  bg: "#1e1e2e",
  surface: "#313244",
  border: "#45475a",
  borderStrong: "#585b70",
  fg: "#cdd6f4",
  fgStrong: "#ffffff",
  muted: "#a6adc8",
  heading: "#cba6f7",
  link: "#89b4fa",
  linkHover: "#74c7ec",
  code: "#fab387",
  accent: "#a6e3a1",
  line: "#89b4fa",
  danger: "#f38ba8",
}

const CATPPUCCIN_LATTE: Palette = {
  bg: "#eff1f5",
  surface: "#e6e9ef",
  border: "#ccd0da",
  borderStrong: "#acb0be",
  fg: "#4c4f69",
  fgStrong: "#2b2d3c",
  muted: "#6c6f85",
  heading: "#8839ef",
  link: "#1e66f5",
  linkHover: "#209fb5",
  code: "#fe640b",
  accent: "#40a02b",
  line: "#1e66f5",
  danger: "#d20f39",
}

const TOKYO_NIGHT: Palette = {
  bg: "#1a1b26",
  surface: "#24283b",
  border: "#292e42",
  borderStrong: "#414868",
  fg: "#a9b1d6",
  fgStrong: "#c0caf5",
  muted: "#565f89",
  heading: "#7aa2f7",
  link: "#7dcfff",
  linkHover: "#bb9af7",
  code: "#ff9e64",
  accent: "#9ece6a",
  line: "#7aa2f7",
  danger: "#f7768e",
}

// A family lists the schemes it has; one with both follows the reader's light/dark setting by default.
export const FAMILIES = {
  gruvbox: { label: "Gruvbox", dark: GRUVBOX_DARK, light: GRUVBOX_LIGHT },
  catppuccin: { label: "Catppuccin", dark: CATPPUCCIN_MOCHA, light: CATPPUCCIN_LATTE },
  "tokyo-night": { label: "Tokyo Night", dark: TOKYO_NIGHT },
} as const satisfies Record<string, { label: string; dark?: Palette; light?: Palette }>
