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
  // Renders any code block no fence handler claimed; the first extension with one wins.
  code?: (source: string, lang: string | undefined, ctx: RenderContext) => string
  image?: (image: MarkdownImage, ctx: RenderContext) => string | undefined | Promise<string | undefined>
  styles?: string
}

// The subset of the Markdown syntax tree (mdast) the extensions read and replace.
type MdNode = {
  type: string
  children?: MdNode[] | undefined
  lang?: string | null | undefined
  value?: string | undefined
  url?: string | undefined
  alt?: string | null | undefined
}

function createContext(): RenderContext {
  const counters = new Map<string, number>()
  return {
    nextId(prefix) {
      const next = (counters.get(prefix) ?? 0) + 1
      counters.set(prefix, next)
      return prefix + next
    },
  }
}

async function renderNode(node: MdNode, extensions: readonly Extension[], ctx: RenderContext): Promise<string | undefined> {
  if (node.type === "code") {
    const lang = node.lang ?? undefined
    const render = lang ? extensions.find((extension) => extension.fences?.[lang])?.fences?.[lang] : undefined
    if (render) return render(node.value ?? "", ctx)
    return extensions.find((extension) => extension.code)?.code?.(node.value ?? "", lang, ctx)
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

async function visit(node: MdNode, extensions: readonly Extension[], ctx: RenderContext): Promise<void> {
  // A paragraph holding only one image becomes the figure itself, not a figure inside a <p>.
  const only = node.type === "paragraph" && node.children?.length === 1 ? node.children[0] : undefined
  const target = only?.type === "image" ? only : node
  const html = await renderNode(target, extensions, ctx)
  if (html !== undefined) return replaceWithHtml(node, html)
  if (target !== node) return
  for (const child of node.children ?? []) await visit(child, extensions, ctx)
}

// A remark plugin: walks the Markdown tree in document order and swaps claimed fences and images
// for the HTML their extension returns.
export function remarkExtensions(extensions: readonly Extension[]) {
  return () => (tree: MdNode) => visit(tree, extensions, createContext())
}

export function extensionStyles(extensions: readonly Extension[]): string[] {
  return extensions.flatMap((extension) => (extension.styles ? [extension.styles] : []))
}
