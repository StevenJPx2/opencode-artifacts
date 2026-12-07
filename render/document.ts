import { readFileSync } from "node:fs"
import { buildPage } from "./astro.ts"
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

export type ComposedContent = { html: string; markdown: string; theme?: ThemeName | undefined }

// Astro emits bare <table> tags; the wrapper is what scrolls on narrow screens.
function wrapTables(html: string): string {
  return html.replaceAll("<table>", '<div class="artifact-table"><table>').replaceAll("</table>", "</table></div>")
}

export async function renderMarkdown(
  markdown: string,
  presentation: Presentation = {},
  extensions: readonly Extension[] = EXTENSIONS,
): Promise<string> {
  const theme = presentation.theme ?? DEFAULT_THEME
  const css = stylesheet([...extensionStyles(extensions), LIGHTBOX_STYLES])
  const html = await buildPage({ markdown, title: presentation.title ?? "Artifact", theme, css }, extensions)
  return wrapTables(addLightboxes(html))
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
  return { html: await renderMarkdown(markdown, { title, theme }), markdown, theme }
}
