import { codeToHtml, isSupportedLanguage, type Theme } from "@pierre/highlights"
import { catppuccinLatte, catppuccinMocha, gruvboxDarkMedium, gruvboxLightMedium, tokyoNight } from "@pierre/highlights/themes"
import { escapeHtml } from "../escape.ts"
import type { Extension } from "../extension.ts"

// The syntax theme for each palette and scheme; keys match `${family}-${scheme}`. Tokens carry
// every theme as --hls-<key> variables; site/src/styles/code.css picks the one in use.
const SYNTAX: Record<string, Theme> = {
  "gruvbox-dark": gruvboxDarkMedium,
  "gruvbox-light": gruvboxLightMedium,
  "catppuccin-dark": catppuccinMocha,
  "catppuccin-light": catppuccinLatte,
  "tokyo-night-dark": tokyoNight,
}

const MAX_HIGHLIGHT_CHARS = 200_000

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
}
