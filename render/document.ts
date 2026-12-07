import { readFileSync } from "node:fs"
import { buildPage, scriptHash } from "./astro.ts"
import { extensionStyles, type Extension } from "./extension.ts"
import { charts } from "./extensions/chart.ts"
import { codeBlocks } from "./extensions/code.ts"
import { localImages } from "./extensions/image.ts"
import { mermaid } from "./extensions/mermaid.ts"
import { addLightboxes, LIGHTBOX_STYLES } from "./lightbox.ts"
import { DEFAULT_THEME, stylesheet, type ThemeName } from "./theme.ts"

export const EXTENSIONS: readonly Extension[] = [mermaid, charts, localImages, codeBlocks]

export type Presentation = { title?: string | undefined; theme?: ThemeName | undefined }

export type ArtifactContent = {
  file?: string | undefined
  markdown?: string | undefined
  theme?: ThemeName | undefined
}

export type RenderedPage = { html: string; scriptHashes: string[] }
export type ComposedContent = RenderedPage & { markdown: string; theme?: ThemeName | undefined }

// Astro emits bare <table> tags; the wrapper is what scrolls on narrow screens.
function wrapTables(html: string): string {
  return html.replaceAll("<table>", '<div class="artifact-table"><table>').replaceAll("</table>", "</table></div>")
}

export async function renderPage(
  markdown: string,
  presentation: Presentation = {},
  extensions: readonly Extension[] = EXTENSIONS,
): Promise<RenderedPage> {
  const theme = presentation.theme ?? DEFAULT_THEME
  const css = stylesheet([...extensionStyles(extensions), LIGHTBOX_STYLES])
  const page = await buildPage({ markdown, title: presentation.title ?? "Artifact", theme, css }, extensions)
  const html = wrapTables(addLightboxes(page.html))
  // Post-processing must leave the page's own scripts byte-for-byte intact, or their hashes break.
  for (const script of page.scripts) if (!html.includes(script)) throw new Error("page script changed after the build")
  return { html, scriptHashes: [...new Set(page.scripts.map(scriptHash))] }
}

export async function renderMarkdown(
  markdown: string,
  presentation: Presentation = {},
  extensions: readonly Extension[] = EXTENSIONS,
): Promise<string> {
  return (await renderPage(markdown, presentation, extensions)).html
}

function chooseMarkdown(content: ArtifactContent, prior: string | undefined): string {
  if (content.file !== undefined && content.markdown !== undefined) throw new Error("provide either file or markdown, not both")
  if (content.file !== undefined) {
    if (!/\.(md|markdown)$/i.test(content.file)) throw new Error("file must be a Markdown (.md) file")
    return readFileSync(content.file, "utf8")
  }
  if (content.markdown !== undefined) return content.markdown
  if (prior !== undefined) return prior
  throw new Error("provide markdown or a .md file")
}

// New content wins; anything left out (Markdown, theme) carries over from the prior version.
export async function composeContent(
  content: ArtifactContent,
  prior: { markdown?: string | undefined; theme?: ThemeName | undefined } = {},
  title?: string,
): Promise<ComposedContent> {
  const markdown = chooseMarkdown(content, prior.markdown)
  const theme = content.theme ?? prior.theme
  return { ...(await renderPage(markdown, { title, theme })), markdown, theme }
}
