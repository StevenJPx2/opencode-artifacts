import { unescapeHtml } from "./escape.ts"

export type RenderContext = {
  // Returns prefix1, prefix2, … so every element an extension emits has a unique, stable id.
  nextId(prefix: string): string
}

export type MarkdownImage = { src: string; alt: string }

// A Markdown extension owns some fenced code languages and/or images, plus the CSS they need.
// Handlers return finished HTML (or a promise of it); an image handler returns undefined to leave
// the image as it was. Handlers run one at a time in document order, so ids stay stable.
export type Extension = {
  name: string
  fences?: Record<string, (source: string, ctx: RenderContext) => string | Promise<string>>
  image?: (image: MarkdownImage, ctx: RenderContext) => string | undefined | Promise<string | undefined>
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

async function replaceAsync(
  value: string,
  pattern: RegExp,
  replace: (match: string, groups: string[]) => Promise<string>,
): Promise<string> {
  let result = ""
  let last = 0
  for (const match of value.matchAll(pattern)) {
    result += value.slice(last, match.index) + (await replace(match[0], match.slice(1)))
    last = match.index + match[0].length
  }
  return result + value.slice(last)
}

export async function applyExtensions(html: string, extensions: readonly Extension[]): Promise<ExtensionResult> {
  const ctx = createContext()
  const used = new Set<Extension>()

  const fenced = await replaceAsync(html, FENCE, async (match, [language = "", escaped = ""]) => {
    const extension = extensions.find((candidate) => candidate.fences?.[language])
    const render = extension?.fences?.[language]
    if (!extension || !render) return match
    used.add(extension)
    return render(unescapeHtml(escaped), ctx)
  })

  const imaged = await replaceAsync(fenced, IMAGE, async (match, [src = "", alt = ""]) => {
    for (const extension of extensions) {
      const rendered = await extension.image?.({ src: unescapeHtml(src), alt: unescapeHtml(alt) }, ctx)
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
