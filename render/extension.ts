import { unescapeHtml } from "./escape.ts"

export type RenderContext = {
  // Returns prefix1, prefix2, … so every element an extension emits has a unique, stable id.
  nextId(prefix: string): string
}

export type MarkdownImage = { src: string; alt: string }

// A Markdown extension owns some fenced code languages and/or images, plus the CSS they need.
// Handlers return finished HTML; an image handler returns undefined to leave the image as it was.
export type Extension = {
  name: string
  fences?: Record<string, (source: string, ctx: RenderContext) => string>
  image?: (image: MarkdownImage, ctx: RenderContext) => string | undefined
  styles?: string
}

export type ExtensionResult = { html: string; styles: string[] }

// Matches the exact markup Bun.markdown.html emits, so raw HTML and nested examples pass through.
const FENCE = /<pre><code class="language-([\w-]+)">([\s\S]*?)<\/code><\/pre>/g
const IMAGE = /<img src="([^"]*)" alt="([^"]*)"(?: title="[^"]*")? \/>/g
const LONE_FIGURE = /<p>(<figure\b[^>]*>[\s\S]*?<\/figure>)<\/p>/g

function createContext(): RenderContext {
  const counters = new Map<string, number>()
  return {
    nextId(prefix) {
      const next = (counters.get(prefix) ?? 0) + 1
      counters.set(prefix, next)
      return `${prefix}${next}`
    },
  }
}

export function applyExtensions(html: string, extensions: readonly Extension[]): ExtensionResult {
  const ctx = createContext()
  const used = new Set<Extension>()

  const fenced = html.replace(FENCE, (match, language: string, escaped: string) => {
    const extension = extensions.find((candidate) => candidate.fences?.[language])
    const render = extension?.fences?.[language]
    if (!extension || !render) return match
    used.add(extension)
    return render(unescapeHtml(escaped), ctx)
  })

  const imaged = fenced.replace(IMAGE, (match, src: string, alt: string) => {
    for (const extension of extensions) {
      const rendered = extension.image?.({ src: unescapeHtml(src), alt: unescapeHtml(alt) }, ctx)
      if (rendered === undefined) continue
      used.add(extension)
      return rendered
    }
    return match
  })

  return {
    html: imaged.replace(LONE_FIGURE, "$1"),
    styles: extensions.flatMap((extension) => (used.has(extension) && extension.styles ? [extension.styles] : [])),
  }
}
