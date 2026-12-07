import { readFileSync } from "node:fs"
import { escapeHtml } from "./escape.ts"
import { applyExtensions, type Extension } from "./extension.ts"
import { charts } from "./extensions/chart.ts"
import { addLightboxes, LIGHTBOX_STYLES } from "./lightbox.ts"
import { localImages } from "./extensions/image.ts"
import { mermaid } from "./extensions/mermaid.ts"
import { stylesheet, type ThemeName } from "./theme.ts"

export const EXTENSIONS: readonly Extension[] = [mermaid, charts, localImages]

// Custom styles replace the generated stylesheet entirely; theme picks the palette otherwise.
export type Presentation = { title?: string | undefined; styles?: string | undefined; theme?: ThemeName | undefined }

export type ArtifactContent = {
  file?: string | undefined
  markdown?: string | undefined
  body?: string | undefined
  styles?: string | undefined
  theme?: ThemeName | undefined
}

export type Source = { markdown: string } | { body: string }

export type ComposedContent = {
  html: string
  source: Source
  styles?: string | undefined
  theme?: ThemeName | undefined
}

export function renderBody(body: string, presentation: Presentation = {}, extensionStyles: readonly string[] = []): string {
  const { title, styles, theme } = presentation
  const titleTag = title ? `<title>${escapeHtml(title)}</title>\n` : ""

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${titleTag}<style>${styles ?? stylesheet(theme, extensionStyles)}</style>
</head>
<body>${body}</body>
</html>`
}

// Bun emits bare <table> tags; the wrapper is what scrolls on narrow screens.
function wrapTables(html: string): string {
  return html.replaceAll("<table>", '<div class="artifact-table"><table>').replaceAll("</table>", "</table></div>")
}

export async function renderMarkdown(
  markdown: string,
  presentation: Presentation = {},
  extensions: readonly Extension[] = EXTENSIONS,
): Promise<string> {
  const { html, styles } = await applyExtensions(Bun.markdown.html(markdown), extensions)
  const zoomable = html.includes(" data-zoom>")
  return renderBody(wrapTables(addLightboxes(html)), presentation, zoomable ? [...styles, LIGHTBOX_STYLES] : styles)
}

export async function renderSource(source: Source, presentation: Presentation): Promise<string> {
  return "markdown" in source ? renderMarkdown(source.markdown, presentation) : renderBody(source.body, presentation)
}

function chooseSource(content: ArtifactContent, prior: Source | undefined): Source {
  const given = [content.file, content.markdown, content.body].filter((value) => value !== undefined)
  if (given.length > 1) throw new Error("provide only one of file, markdown, or body")

  if (content.file !== undefined) {
    const text = readFileSync(content.file, "utf8")
    return /\.(md|markdown)$/i.test(content.file) ? { markdown: text } : { body: text }
  }
  if (content.markdown !== undefined) return { markdown: content.markdown }
  if (content.body !== undefined) return { body: content.body }
  if (prior) return prior
  throw new Error("provide markdown or body")
}

// New content wins; anything left out (source, styles, theme) carries over from the prior version.
export async function composeContent(
  content: ArtifactContent,
  prior: { source?: Source | undefined; styles?: string | undefined; theme?: ThemeName | undefined } = {},
  title?: string,
): Promise<ComposedContent> {
  const source = chooseSource(content, prior.source)
  const styles = content.styles ?? prior.styles
  const theme = content.theme ?? prior.theme
  return { html: await renderSource(source, { title, styles, theme }), source, styles, theme }
}
