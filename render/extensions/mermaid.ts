import { render as renderDiagram, RenderError } from "ondine/compiler"
import { escapeHtml } from "../escape.ts"
import type { Extension, RenderContext } from "../extension.ts"

export const MAX_MERMAID_SOURCE_CHARS = 10_000
const MAX_MERMAID_SVG_CHARS = 400_000

function errorBlock(ctx: RenderContext, id: string, message: string): string {
  ctx.report(message, id)
  return `<figure id="${escapeHtml(id)}" class="artifact-mermaid artifact-mermaid-error artifact-error" role="alert">Mermaid diagram could not be rendered: ${escapeHtml(message)}</figure>`
}

function describeError(error: unknown): string {
  if (error instanceof RenderError) {
    const column = error.column > 0 ? `:${error.column}` : ""
    return error.line > 0 ? `${error.message} (line ${error.line}${column})` : error.message
  }
  return error instanceof Error ? error.message : String(error)
}

function renderMermaid(source: string, ctx: RenderContext): string {
  const id = ctx.nextId("mermaid")
  const trimmed = source.trim()
  if (trimmed.length === 0) return errorBlock(ctx, id, "empty diagram")
  if (trimmed.length > MAX_MERMAID_SOURCE_CHARS) {
    return errorBlock(ctx, id, `source exceeds ${MAX_MERMAID_SOURCE_CHARS} characters`)
  }
  try {
    const { svg } = renderDiagram(trimmed, { idPrefix: id, limit: MAX_MERMAID_SOURCE_CHARS, outputLimit: MAX_MERMAID_SVG_CHARS })
    if (svg.length > MAX_MERMAID_SVG_CHARS) return errorBlock(ctx, id, "rendered SVG is too large")
    return `<figure id="${escapeHtml(id)}" class="artifact-mermaid" data-diagram="${escapeHtml(id)}" data-zoom>${svg}</figure>`
  } catch (error) {
    return errorBlock(ctx, id, describeError(error))
  }
}

export const mermaid: Extension = {
  name: "mermaid",
  fences: { mermaid: (source, ctx) => renderMermaid(source, ctx) },
  styles: `
.artifact-mermaid { margin: 1.25rem 0; text-align: center; }
.ondine {
  --ondine-bg: var(--a-bg);
  --ondine-fg: var(--a-fg);
  --ondine-line: var(--a-line);
  --ondine-border: var(--a-muted);
  --ondine-muted: var(--a-muted);
  --ondine-surface: var(--a-surface);
  --ondine-accent: var(--a-accent);
  --ondine-font: 'JetBrains Mono', Menlo, Monaco, monospace;
}
`,
}
