import { FAMILIES } from "./palettes.ts"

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
  // Distinct colours for chart series, in order.
  series1: string
  series2: string
  series3: string
  series4: string
  series5: string
  series6: string
}

export const SERIES_ROLES = ["series1", "series2", "series3", "series4", "series5", "series6"] as const

export type Family = keyof typeof FAMILIES
export type Mode = "auto" | "dark" | "light"
// "gruvbox" starts in the family's default mode; "gruvbox-light" pins one scheme.
export type ThemeName = Family | `${Family}-dark` | `${Family}-light`
export type ResolvedTheme = { family: Family; mode: Mode }

export const FAMILY_NAMES = Object.keys(FAMILIES) as Family[]
export const DEFAULT_THEME: ThemeName = "gruvbox"

export function familyModes(family: Family): Mode[] {
  const { dark, light } = FAMILIES[family] as { dark?: Palette; light?: Palette }
  return dark && light ? ["auto", "dark", "light"] : [dark ? "dark" : "light"]
}

export const THEME_NAMES: ThemeName[] = FAMILY_NAMES.flatMap((family) => [
  family,
  ...familyModes(family)
    .filter((mode) => mode !== "auto")
    .map((mode) => `${family}-${mode}` as ThemeName),
])

export function isThemeName(value: unknown): value is ThemeName {
  return typeof value === "string" && (THEME_NAMES as string[]).includes(value)
}

export function resolveTheme(name: ThemeName = DEFAULT_THEME): ResolvedTheme {
  const family = FAMILY_NAMES.find((candidate) => name === candidate || name.startsWith(candidate + "-"))
  if (!family) throw new Error("unknown theme " + name)
  const suffix = name.slice(family.length + 1)
  const mode = suffix === "dark" || suffix === "light" ? suffix : familyModes(family)[0]
  return { family, mode: mode ?? "dark" }
}

function kebab(role: string): string {
  return role.replace(/[A-Z]|\d+/g, (part) => `-${part.toLowerCase()}`)
}

export function roleVariable(role: keyof Palette): string {
  return `var(--a-${kebab(role)})`
}

function paletteVariables(palette: Palette): string {
  return Object.entries(palette)
    .map(([role, colour]) => `  --a-${kebab(role)}: ${colour};`)
    .join("\n")
}

function rule(selector: string, scheme: "light" | "dark" | "light dark", palette: Palette): string {
  return `${selector} {\n  color-scheme: ${scheme};\n${paletteVariables(palette)}\n}`
}

// Every family is in every page; <html data-palette data-mode> picks one, so the reader can switch
// palettes without a rebuild. The page is built with the artifact's own theme already selected.
export function themeVariables(): string {
  return FAMILY_NAMES.flatMap((family) => {
    const { dark, light } = FAMILIES[family] as { dark?: Palette; light?: Palette }
    const at = (mode: Mode) => `:root[data-palette="${family}"][data-mode="${mode}"]`
    const darkOrLight = (dark ?? light) as Palette
    const lightOrDark = (light ?? dark) as Palette
    const autoRules =
      dark && light
        ? [rule(at("auto"), "light dark", dark), `@media (prefers-color-scheme: light) {\n${rule(at("auto"), "light", light)}\n}`]
        : [rule(at("auto"), dark ? "dark" : "light", darkOrLight)]
    return [rule(at("dark"), dark ? "dark" : "light", darkOrLight), rule(at("light"), light ? "light" : "dark", lightOrDark), ...autoRules]
  }).join("\n")
}

const MONO = "'JetBrains Mono', Menlo, Monaco, monospace"

// Body-only artifacts get a small readable baseline written against the --a-* variables.
const BASE_STYLES = `
:root {
  background: var(--a-bg);
  color: var(--a-fg);
  font-family: ${MONO};
  font-size: 16px;
  line-height: 1.5;
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
body { margin: 0; }
.artifact { max-width: 48rem; margin: 0 auto; padding: 2rem 1.25rem; overflow-wrap: break-word; }
@media (max-width: 40rem) {
  :root { font-size: 14px; }
  .artifact { padding: 1rem 0.75rem; }
}
h1, h2, h3, h4, h5, h6 { color: var(--a-heading); }
a { color: var(--a-link); text-decoration: underline; }
a:hover { color: var(--a-link-hover); }
code { color: var(--a-code); background: var(--a-surface); padding: 0.1em 0.35em; border-radius: 3px; }
pre { background: var(--a-surface); border: 1px solid var(--a-border); padding: 1rem; overflow-x: auto; }
pre code { background: none; padding: 0; }
blockquote { border-left: 3px solid var(--a-border-strong); margin-left: 0; padding-left: 1rem; color: var(--a-muted); }
hr { border: none; border-top: 1px solid var(--a-border); }
/* Wide tables scroll inside themselves instead of widening the page. Markdown tables get a
   wrapper so columns keep their natural width; bare tables in HTML bodies scroll as blocks. */
.artifact-table { max-width: 100%; overflow-x: auto; margin: 1rem 0; }
.artifact-table > table { width: max-content; min-width: 100%; }
table { border-collapse: collapse; }
:not(.artifact-table) > table { display: block; max-width: 100%; overflow-x: auto; }
th, td { border: 1px solid var(--a-border); padding: 0.4rem 0.6rem; text-align: left; vertical-align: top; overflow-wrap: normal; }
td { max-width: 40ch; }
th { background: var(--a-surface); color: var(--a-fg-strong); }
img, svg, video { max-width: 100%; height: auto; }
figure { margin-left: 0; margin-right: 0; max-width: 100%; overflow-x: auto; }
button, input, select, textarea { font: inherit; color: inherit; }
::selection { background: var(--a-border); }
.artifact-error { color: var(--a-danger); border: 1px solid var(--a-danger); padding: 0.75rem 1rem; text-align: left; }
`

export function stylesheet(extensionStyles: readonly string[] = []): string {
  return [themeVariables(), BASE_STYLES, ...extensionStyles].join("\n")
}
