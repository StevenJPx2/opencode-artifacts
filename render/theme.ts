// Colours by role, so stylesheets and extensions never name a concrete colour.
export type Palette = {
  bg: string
  surface: string
  border: string
  borderStrong: string
  fg: string
  fgStrong: string
  muted: string
  heading: string
  link: string
  linkHover: string
  code: string
  accent: string
  line: string
  danger: string
}

export type Theme = {
  // A theme with both schemes follows the reader's prefers-color-scheme, dark first.
  dark?: Palette
  light?: Palette
}

// WebTUI gruvbox palettes: https://github.com/webtui/webtui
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

export const THEMES = {
  gruvbox: { dark: GRUVBOX_DARK, light: GRUVBOX_LIGHT },
  "gruvbox-dark": { dark: GRUVBOX_DARK },
  "gruvbox-light": { light: GRUVBOX_LIGHT },
} as const satisfies Record<string, Theme>

export type ThemeName = keyof typeof THEMES
export const THEME_NAMES = Object.keys(THEMES) as ThemeName[]
export const DEFAULT_THEME: ThemeName = "gruvbox"

export function isThemeName(value: unknown): value is ThemeName {
  return typeof value === "string" && Object.hasOwn(THEMES, value)
}

function kebab(role: string): string {
  return role.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`)
}

function paletteVariables(palette: Palette): string {
  return Object.entries(palette)
    .map(([role, colour]) => `  --a-${kebab(role)}: ${colour};`)
    .join("\n")
}

export function themeVariables(theme: Theme): string {
  const { dark, light } = theme
  if (dark && light) {
    return `:root {\n  color-scheme: light dark;\n${paletteVariables(dark)}\n}
@media (prefers-color-scheme: light) {\n:root {\n${paletteVariables(light)}\n}\n}`
  }
  const only = dark ?? light
  if (!only) throw new Error("theme needs a dark or light palette")
  return `:root {\n  color-scheme: ${dark ? "dark" : "light"};\n${paletteVariables(only)}\n}`
}

const MONO = "'JetBrains Mono', Menlo, Monaco, monospace"

// Body-only artifacts get a small readable baseline written against the --a-* variables.
export const BASE_STYLES = `
:root {
  background: var(--a-bg);
  color: var(--a-fg);
  font-family: ${MONO};
  font-size: 16px;
  line-height: 1.5;
}
* { box-sizing: border-box; }
body { max-width: 48rem; margin: 0 auto; padding: 2rem 1.25rem; }
h1, h2, h3, h4, h5, h6 { color: var(--a-heading); }
a { color: var(--a-link); text-decoration: underline; }
a:hover { color: var(--a-link-hover); }
code { color: var(--a-code); background: var(--a-surface); padding: 0.1em 0.35em; border-radius: 3px; }
pre { background: var(--a-surface); border: 1px solid var(--a-border); padding: 1rem; overflow-x: auto; }
pre code { background: none; padding: 0; }
blockquote { border-left: 3px solid var(--a-border-strong); margin-left: 0; padding-left: 1rem; color: var(--a-muted); }
hr { border: none; border-top: 1px solid var(--a-border); }
table { border-collapse: collapse; width: 100%; }
th, td { border: 1px solid var(--a-border); padding: 0.4rem 0.6rem; text-align: left; }
th { background: var(--a-surface); color: var(--a-fg-strong); }
img, svg, video { max-width: 100%; height: auto; }
button, input, select, textarea { font: inherit; color: inherit; }
::selection { background: var(--a-border); }
.artifact-error { color: var(--a-danger); border: 1px solid var(--a-danger); padding: 0.75rem 1rem; text-align: left; }
`

export function stylesheet(themeName: ThemeName = DEFAULT_THEME, extensionStyles: readonly string[] = []): string {
  return [themeVariables(THEMES[themeName]), BASE_STYLES, ...extensionStyles].join("\n")
}
