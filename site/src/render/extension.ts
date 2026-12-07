import type { ImageUpload } from "../../../protocol.ts"

// Something in the Markdown that could not render. The page shows it in place; the tool result
// lists it so the agent can fix the source. line is the block's first line in the Markdown.
export type Problem = { line: number | undefined; block: string | undefined; message: string }

export type RenderContext = {
  // Returns prefix1, prefix2, … so every element an extension emits has a unique, stable id.
  nextId(prefix: string): string
  // Records a problem with the block being rendered; block is the id of its error box, if any.
  report(message: string, block?: string): void
  // A local image the plugin uploaded with the Markdown, by its src as written.
  uploaded(src: string): ImageUpload | undefined
}

type MarkdownImage = { src: string; alt: string }

// A Markdown extension owns some fenced code languages and/or images, plus the CSS they need.
// Handlers return finished HTML (or a promise of it); an image handler returns undefined to leave
// the image as it was. Handlers run one at a time in document order, so ids stay stable.
export type Extension = {
  name: string
  fences?: Record<string, (source: string, ctx: RenderContext) => string | Promise<string>>
  // Renders any code block no fence handler claimed; the first extension with one wins.
  code?: (source: string, lang: string | undefined, ctx: RenderContext) => string
  // Sees each raw HTML block or inline tag; returning HTML replaces it.
  html?: (value: string, ctx: RenderContext) => string | undefined
  image?: (image: MarkdownImage, ctx: RenderContext) => string | undefined | Promise<string | undefined>
}

// The subset of the Markdown syntax tree (mdast) the extensions read and replace.
type MdNode = {
  type: string
  children?: MdNode[] | undefined
  lang?: string | null | undefined
  value?: string | undefined
  url?: string | undefined
  alt?: string | null | undefined
  position?: { start: { line: number } } | undefined
}

type WalkContext = RenderContext & { line: number | undefined }

function createContext(problems: Problem[], images: Readonly<Record<string, ImageUpload>>): WalkContext {
  const counters = new Map<string, number>()
  const ctx: WalkContext = {
    line: undefined,
    nextId(prefix) {
      const next = (counters.get(prefix) ?? 0) + 1
      counters.set(prefix, next)
      return prefix + next
    },
    report(message, block) {
      problems.push({ line: ctx.line, block, message })
    },
    uploaded(src) {
      return Object.hasOwn(images, src) ? images[src] : undefined
    },
  }
  return ctx
}

async function renderNode(node: MdNode, extensions: readonly Extension[], ctx: RenderContext): Promise<string | undefined> {
  if (node.type === "code") {
    const lang = node.lang ?? undefined
    const render = lang ? extensions.find((extension) => extension.fences?.[lang])?.fences?.[lang] : undefined
    if (render) return render(node.value ?? "", ctx)
    return extensions.find((extension) => extension.code)?.code?.(node.value ?? "", lang, ctx)
  }
  if (node.type === "html") {
    for (const extension of extensions) {
      const rendered = extension.html?.(node.value ?? "", ctx)
      if (rendered !== undefined) return rendered
    }
  }
  if (node.type === "image") {
    for (const extension of extensions) {
      const rendered = await extension.image?.({ src: node.url ?? "", alt: node.alt ?? "" }, ctx)
      if (rendered !== undefined) return rendered
    }
  }
  return undefined
}

function replaceWithHtml(node: MdNode, html: string): void {
  for (const key of Object.keys(node)) delete (node as Record<string, unknown>)[key]
  Object.assign(node, { type: "html", value: html })
}

async function visit(node: MdNode, extensions: readonly Extension[], ctx: WalkContext): Promise<void> {
  // A paragraph holding only one image becomes the figure itself, not a figure inside a <p>.
  const only = node.type === "paragraph" && node.children?.length === 1 ? node.children[0] : undefined
  const target = only?.type === "image" ? only : node
  ctx.line = target.position?.start.line
  const html = await renderNode(target, extensions, ctx)
  if (html !== undefined) return replaceWithHtml(node, html)
  if (target !== node) return
  for (const child of node.children ?? []) await visit(child, extensions, ctx)
}

// A remark plugin: walks the Markdown tree in document order and swaps claimed fences and images
// for the HTML their extension returns. Problems the extensions report are appended to problems.
export function remarkExtensions(
  extensions: readonly Extension[],
  problems: Problem[] = [],
  images: Readonly<Record<string, ImageUpload>> = {},
) {
  return () => (tree: MdNode) => visit(tree, extensions, createContext(problems, images))
}
