import { codeToHtml, isSupportedLanguage, type Theme } from "@pierre/highlights"
import {
  catppuccinLatte,
  catppuccinMocha,
  gruvboxDarkMedium,
  gruvboxLightMedium,
  nord,
  rosePine,
  rosePineDawn,
  solarizedDark,
  solarizedLight,
  tokyoNight,
} from "@pierre/highlights/themes"
import { escapeHtml } from "../escape.ts"
import type { Extension } from "../extension.ts"
import { FAMILIES } from "../palettes.ts"
import { FAMILY_NAMES, type Family } from "../theme.ts"

// The syntax theme for each palette and scheme; keys match `${family}-${scheme}`.
const SYNTAX: Record<string, Theme> = {
  "gruvbox-dark": gruvboxDarkMedium,
  "gruvbox-light": gruvboxLightMedium,
  "catppuccin-dark": catppuccinMocha,
  "catppuccin-light": catppuccinLatte,
  "rose-pine-dark": rosePine,
  "rose-pine-light": rosePineDawn,
  "solarized-dark": solarizedDark,
  "solarized-light": solarizedLight,
  "tokyo-night-dark": tokyoNight,
  "nord-dark": nord,
}

const PREFIX = "--hls-"
const MAX_HIGHLIGHT_CHARS = 200_000

function token(key: string): string {
  const v = PREFIX + key
  return `color: var(${v}); font-style: var(${v}-font-style, normal); font-weight: var(${v}-font-weight, normal);`
}

// Every token carries the colours of all palettes; the palette the reader picked chooses which apply.
function syntaxStyles(): string {
  return FAMILY_NAMES.flatMap((family: Family) => {
    const { dark, light } = FAMILIES[family] as { dark?: unknown; light?: unknown }
    const darkKey = family + "-" + (dark ? "dark" : "light")
    const lightKey = family + "-" + (light ? "light" : "dark")
    const at = (mode: string) => `:root[data-palette="${family}"][data-mode="${mode}"] .highlights span`
    const rules = [`${at("dark")} { ${token(darkKey)} }`, `${at("light")} { ${token(lightKey)} }`, `${at("auto")} { ${token(darkKey)} }`]
    if (dark && light) rules.push(`@media (prefers-color-scheme: light) { ${at("auto")} { ${token(lightKey)} } }`)
    return rules
  }).join("\n")
}

function highlight(source: string, lang: string | undefined): string {
  if (!lang || !isSupportedLanguage(lang) || source.length > MAX_HIGHLIGHT_CHARS) {
    return '<pre class="highlights"><code>' + escapeHtml(source) + "</code></pre>"
  }
  return new TextDecoder().decode(codeToHtml(source, { lang, themes: SYNTAX, defaultColor: false }))
}

export const codeBlocks: Extension = {
  name: "code",
  code(source, lang) {
    const label = lang ? '<span class="artifact-code-lang">' + escapeHtml(lang) + "</span>" : ""
    // The copy button stays hidden until the page script runs; without scripts it would do nothing.
    return (
      '<div class="artifact-code">' +
      label +
      '<button type="button" class="artifact-copy" hidden>copy</button>' +
      highlight(source.replace(/\n$/, ""), lang) +
      "</div>"
    )
  },
  styles: `
.artifact-code { position: relative; margin: 1rem 0; }
.artifact-code pre { margin: 0; }
.artifact-code pre.highlights { background: var(--a-surface) !important; color: var(--a-fg); }
.artifact-code-lang, .artifact-copy {
  position: absolute; top: 0; font: inherit; font-size: 0.75rem; line-height: 1.2;
  padding: 0.1rem 0.6ch; color: var(--a-muted); background: var(--a-bg); border: 1px solid var(--a-border);
}
.artifact-code-lang { left: 0; border-top: 0; border-left: 0; }
.artifact-copy { right: 0; border-top: 0; border-right: 0; cursor: pointer; }
.artifact-copy:hover, .artifact-copy:focus-visible { color: var(--a-fg-strong); border-color: var(--a-accent); outline: none; }
.artifact-copy[data-copied] { color: var(--a-accent); }
.artifact-code:has(.artifact-code-lang) pre, .artifact-code:has(.artifact-copy:not([hidden])) pre { padding-top: 1.75rem; }
${syntaxStyles()}
`,
}
