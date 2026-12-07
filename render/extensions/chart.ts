import { loader as vegaLoader, parse, View } from "vega"
import { compile, type TopLevelSpec } from "vega-lite"
import { escapeHtml } from "../escape.ts"
import type { Extension, RenderContext } from "../extension.ts"
import { roleVariable, SERIES_ROLES, type Palette } from "../theme.ts"

const MAX_CHART_SOURCE_CHARS = 50_000
const MAX_CHART_SVG_CHARS = 400_000

const MONO = "'JetBrains Mono', Menlo, Monaco, monospace"

// Vega needs concrete colours, but charts must follow the page's theme (and light/dark switch).
// Each role gets a sentinel colour that is swapped for its CSS variable after rendering.
const THEMED_ROLES = ["fg", "muted", "border", "borderStrong", "bg", ...SERIES_ROLES] as const satisfies readonly (keyof Palette)[]
type ThemedRole = (typeof THEMED_ROLES)[number]

const SENTINEL: Record<ThemedRole, string> = Object.fromEntries(
  THEMED_ROLES.map((role, index) => [role, `#c0ffe${index.toString(16)}`]),
) as Record<ThemedRole, string>

const VARIABLE_BY_SENTINEL = new Map(THEMED_ROLES.map((role) => [SENTINEL[role], roleVariable(role)]))

// A terminal look: monospace, square marks, dashed grid, muted chrome, the palette's series colours.
const TUI_CONFIG = {
  background: null,
  font: MONO,
  padding: 4,
  view: { stroke: SENTINEL.border, continuousWidth: 340, continuousHeight: 220 },
  axis: {
    domainColor: SENTINEL.borderStrong,
    tickColor: SENTINEL.borderStrong,
    gridColor: SENTINEL.border,
    gridDash: [2, 3],
    labelColor: SENTINEL.muted,
    titleColor: SENTINEL.fg,
    labelFont: MONO,
    titleFont: MONO,
    labelFontSize: 11,
    titleFontSize: 11,
    titleFontWeight: "normal",
  },
  legend: {
    orient: "bottom",
    direction: "horizontal",
    labelFontSize: 11,
    labelColor: SENTINEL.fg,
    titleColor: SENTINEL.fg,
    labelFont: MONO,
    titleFont: MONO,
    titleFontWeight: "normal",
    symbolType: "square",
  },
  header: { labelColor: SENTINEL.fg, titleColor: SENTINEL.fg, labelFont: MONO, titleFont: MONO },
  title: { color: SENTINEL.fg, font: MONO, fontWeight: "normal", anchor: "start" },
  mark: { color: SENTINEL.series1 },
  bar: { cornerRadius: 0 },
  arc: { stroke: SENTINEL.bg, strokeWidth: 1 },
  line: { strokeWidth: 1.5 },
  point: { filled: true, size: 36 },
  range: { category: SERIES_ROLES.map((role) => SENTINEL[role]) },
} as const

// Charts are rendered on this Mac at publish time, so they may not fetch anything.
function offlineLoader() {
  const loader = vegaLoader()
  const refuse = async () => {
    throw new Error("charts must use inline data (data.values); URLs are not loaded")
  }
  loader.load = refuse
  loader.sanitize = refuse
  return loader
}

const THEMED_ATTRIBUTE = /\s(fill|stroke)="(#c0ffe[0-9a-f])"/g

function themeSvg(svg: string): string {
  return svg.replace(/<[a-zA-Z][^>]*>/g, (tag) => {
    const styles: string[] = []
    const stripped = tag.replace(THEMED_ATTRIBUTE, (_match, property: string, sentinel: string) => {
      styles.push(`${property}:${VARIABLE_BY_SENTINEL.get(sentinel)}`)
      return ""
    })
    return styles.length === 0 ? tag : stripped.replace(/\s*(\/?)>$/, ` style="${styles.join(";")}"$1>`)
  })
}

function errorBlock(ctx: RenderContext, id: string, message: string): string {
  ctx.report(message, id)
  return `<figure id="${escapeHtml(id)}" class="artifact-chart artifact-chart-error artifact-error" role="alert">Chart could not be rendered: ${escapeHtml(message)}</figure>`
}

function captionOf(title: unknown): string | undefined {
  if (typeof title === "string") return title
  if (typeof title === "object" && title !== null && typeof (title as { text?: unknown }).text === "string") {
    return (title as { text: string }).text
  }
  return undefined
}

// Vega swallows loader failures and draws an empty chart, so URLs are refused up front;
// the loader below is a second guard.
function hasUrl(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasUrl)
  if (typeof value !== "object" || value === null) return false
  return Object.entries(value).some(([key, child]) => key === "url" || hasUrl(child))
}

function parseSpec(source: string): Record<string, unknown> {
  const spec: unknown = JSON.parse(source)
  if (typeof spec !== "object" || spec === null || Array.isArray(spec)) throw new Error("a chart is a Vega-Lite JSON object")
  if (hasUrl(spec)) throw new Error("charts must use inline data (data.values); URLs are not loaded")
  return spec as Record<string, unknown>
}

async function renderChart(source: string, ctx: RenderContext): Promise<string> {
  const id = ctx.nextId("chart")
  const trimmed = source.trim()
  if (trimmed.length === 0) return errorBlock(ctx, id, "empty chart")
  if (trimmed.length > MAX_CHART_SOURCE_CHARS) return errorBlock(ctx, id, `source exceeds ${MAX_CHART_SOURCE_CHARS} characters`)

  try {
    // The title moves into the box's caption instead of being drawn inside the SVG.
    const { title, ...spec } = parseSpec(trimmed)
    const caption = captionOf(title)
    // Safe: Vega-Lite validates the spec while compiling and throws on anything it cannot use.
    const { spec: vegaSpec } = compile(spec as unknown as TopLevelSpec, { config: TUI_CONFIG as never })
    const view = new View(parse(vegaSpec), { renderer: "none", loader: offlineLoader() })
    const svg = themeSvg(await view.toSVG())
    view.finalize()
    if (svg.length > MAX_CHART_SVG_CHARS) return errorBlock(ctx, id, "rendered SVG is too large")

    const label = caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : ""
    return `<figure id="${escapeHtml(id)}" class="artifact-chart" data-zoom>${label}${svg}</figure>`
  } catch (error) {
    return errorBlock(ctx, id, error instanceof Error ? error.message : String(error))
  }
}

export const charts: Extension = {
  name: "charts",
  fences: { chart: (source, ctx) => renderChart(source, ctx) },
  // A WebTUI-style box: square border, title set into the top edge.
  styles: `
.artifact-chart { position: relative; margin: 1.75rem 0 1.25rem; padding: 1rem 0.5rem 0.5rem; border: 1px solid var(--a-border-strong); text-align: center; overflow: visible; }
.artifact-chart > figcaption { position: absolute; top: -0.75em; left: 1ch; padding: 0 1ch; background: var(--a-bg); color: var(--a-fg-strong); font-size: 0.9rem; line-height: 1.5; text-align: left; max-width: calc(100% - 2ch); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.artifact-chart > svg { display: block; margin: 0 auto; max-width: 100%; height: auto; }
.artifact-chart.artifact-error { padding: 0.75rem 1rem; text-align: left; }
`,
}
