import { afterAll, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { renderBody, renderMarkdown } from "./document.ts"
import { applyExtensions, type Extension } from "./extension.ts"
import { MAX_IMAGE_BYTES } from "./extensions/image.ts"
import { MAX_MERMAID_SOURCE_CHARS } from "./extensions/mermaid.ts"
import { THEMES, isThemeName, stylesheet, themeVariables } from "./theme.ts"

const F = String.fromCharCode(96).repeat(3)
const cacheRoot = mkdtempSync(join(tmpdir(), "opencode-artifacts-render-"))

afterAll(() => {
  rmSync(cacheRoot, { recursive: true, force: true })
})

describe("artifact themes", () => {
  test("the default theme follows the reader's light/dark setting", async () => {
    const css = stylesheet()
    expect(css).toContain("color-scheme: light dark")
    expect(css).toContain("--a-bg: #282828")
    expect(css).toMatch(/@media \(prefers-color-scheme: light\) \{\n:root \{[^}]*--a-bg: #fbf1c7/)
  })

  test("single-scheme themes pin one palette", async () => {
    const dark = stylesheet("gruvbox-dark")
    expect(dark).toContain("color-scheme: dark;")
    expect(dark).not.toContain("prefers-color-scheme")
    const light = stylesheet("gruvbox-light")
    expect(light).toContain("color-scheme: light;")
    expect(light).toContain("--a-bg: #fbf1c7")
    expect(light).not.toContain("--a-bg: #282828")
  })

  test("every palette role becomes a variable the base styles can use", async () => {
    const variables = themeVariables(THEMES.gruvbox)
    for (const role of ["--a-fg-strong", "--a-border-strong", "--a-link-hover", "--a-danger"]) {
      expect(variables).toContain(role)
    }
    expect(isThemeName("gruvbox-light")).toBe(true)
    expect(isThemeName("solarized")).toBe(false)
    expect(isThemeName("toString")).toBe(false)
  })

  test("documents pick their theme, and custom styles replace the stylesheet", async () => {
    expect(renderBody("<p>x</p>", { theme: "gruvbox-light" })).toContain("--a-bg: #fbf1c7")
    expect(renderBody("<p>x</p>", { theme: "gruvbox-light", styles: "p{}" })).not.toContain("--a-bg")
  })
})

describe("artifact extensions", () => {
  const shout: Extension = {
    name: "shout",
    fences: { shout: (source, ctx) => '<p id="' + ctx.nextId("shout") + '" class="shout">' + source.trim().toUpperCase() + "</p>" },
    styles: ".shout { color: var(--a-accent); }",
  }

  test("a fence handler receives the unescaped source and adds its styles once used", async () => {
    const result = await applyExtensions(Bun.markdown.html(F + "shout\na < b & c\n" + F + "\n\n" + F + "shout\nagain\n" + F), [shout])
    expect(result.html).toContain('<p id="shout1" class="shout">A < B & C</p>')
    expect(result.html).toContain('id="shout2"')
    expect(result.styles).toEqual([".shout { color: var(--a-accent); }"])
  })

  test("unused extensions add no styles and leave other fences alone", async () => {
    const result = await applyExtensions(Bun.markdown.html(F + "js\nlet a = 1\n" + F), [shout])
    expect(result.html).toContain('<code class="language-js">')
    expect(result.styles).toEqual([])
  })

  test("renderMarkdown accepts a custom extension list", async () => {
    const html = await renderMarkdown(F + "shout\nhi\n" + F, {}, [shout])
    expect(html).toContain('class="shout">HI</p>')
    expect(html).toContain(".shout { color: var(--a-accent); }")
  })
})

describe("artifact Mermaid fences", () => {
  const diagram = "flowchart LR\n  A --> B"

  test("renders one fence as an inline SVG figure", async () => {
    const html = await renderMarkdown(`# Diagram

\`\`\`mermaid
${diagram}
\`\`\``)
    expect(html).toContain("<h1>Diagram</h1>")
    expect(html).toContain('id="mermaid1" class="artifact-mermaid artifact-zoom" data-diagram="mermaid1"')
    expect(html).toContain("<svg")
    expect(html).toContain("ondine-flowchart")
    expect(html).toContain("</svg>")
    expect(html).not.toContain("```mermaid")
  })

  test("gives two fences unique ids", async () => {
    const html = await renderMarkdown(`\`\`\`mermaid
${diagram}
\`\`\`

\`\`\`mermaid
flowchart LR
  C --> D
\`\`\``)
    expect(html).toContain('id="mermaid1"')
    expect(html).toContain('id="mermaid2"')
    expect([...html.matchAll(/<figure id="([^"]+)"/g)].map((match) => match[1])).toEqual(["mermaid1", "mermaid2"])
    expect(html.match(/<svg/g)?.length).toBe(2)
  })

  test("themes diagrams with the artifact palette", async () => {
    const html = await renderMarkdown(F + "mermaid\n" + diagram + "\n" + F)
    expect(html).toContain("--ondine-bg: var(--a-bg)")
    expect(html).toContain("--a-bg: #282828")
  })

  test("leaves a mermaid example nested inside another fence alone", async () => {
    const html = await renderMarkdown(F + F + "markdown\n" + F + "mermaid\n" + diagram + "\n" + F + "\n" + F + F)
    expect(html).toContain('class="language-markdown"')
    expect(html).not.toContain("<svg")
    expect(html).not.toContain(".ondine {")
  })

  test("contains invalid syntax in a visible error block", async () => {
    const html = await renderMarkdown("\`\`\`mermaid\nflowchart LR\n  A -->\n\`\`\`")
    expect(html).toContain("artifact-mermaid-error")
    expect(html).toContain("Parse error")
    expect(html).not.toContain("<svg")
  })

  test("contains oversized source in a visible error block", async () => {
    const source = `flowchart LR\n  A[${"x".repeat(MAX_MERMAID_SOURCE_CHARS)}] --> B`
    const html = await renderMarkdown(`\`\`\`mermaid\n${source}\n\`\`\``)
    expect(html).toContain("artifact-mermaid-error")
    expect(html).toContain("source exceeds")
    expect(html).not.toContain("<svg")
  })

  test("keeps Markdown without fences unchanged", async () => {
    const html = await renderMarkdown("# Plain\n\nSome **text** and a [link](https://example.com).")
    expect(html).toContain("<h1>Plain</h1>")
    expect(html).toContain("<strong>text</strong>")
    expect(html).not.toContain("<svg")
    expect(html).not.toContain("<figure")
    expect(html).not.toContain("ondine-flowchart")
  })
})

describe("artifact markdown images", () => {
  const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAF/gL+5gUAAAAASUVORK5CYII="

  test("embeds one local image with its alt text as a caption", async () => {
    const path = join(cacheRoot, "chart.png")
    writeFileSync(path, Buffer.from(PNG, "base64"))
    const html = await renderMarkdown(`![Sales by region](${path})`)
    expect(html).toContain(`id="image1" class="artifact-image"`)
    expect(html).toContain("data:image/png;base64,")
    expect(html).toContain("alt=\"Sales by region\"")
    expect(html).toContain("<figcaption>Sales by region</figcaption>")
    expect(html).not.toContain('class="artifact-image artifact-image-error"')
  })

  test("embeds several images with unique ids and supports angle-bracket paths", async () => {
    const first = join(cacheRoot, "one.png")
    const second = join(cacheRoot, "two.png")
    writeFileSync(first, Buffer.from(PNG, "base64"))
    writeFileSync(second, Buffer.from(PNG, "base64"))
    const html = await renderMarkdown(`![First](${first})\n\n![Second](<${second}>)`)
    expect([...html.matchAll(/<figure id="([^"]+)"/g)].map((match) => match[1])).toEqual(["image1", "image2"])
    expect(html.match(/<img /g)?.length).toBe(2)
    expect(html).toContain("<figcaption>First</figcaption>")
    expect(html).toContain("<figcaption>Second</figcaption>")
  })

  test("escapes the caption and alt text", async () => {
    const path = join(cacheRoot, "escaped.png")
    writeFileSync(path, Buffer.from(PNG, "base64"))
    const html = await renderMarkdown(`![<b>& "x"</b>](<${path}>)`)
    expect(html).toContain("<figcaption>&lt;b&gt;&amp; &quot;x&quot;&lt;/b&gt;</figcaption>")
    expect(html).toContain("alt=\"&lt;b&gt;&amp; &quot;x&quot;&lt;/b&gt;\"")
    expect(html).not.toContain("<figcaption><b>")
  })

  test("rejects unsupported image types", async () => {
    const path = join(cacheRoot, "notes.txt")
    writeFileSync(path, "not an image")
    const html = await renderMarkdown(`![Notes](${path})`)
    expect(html).toContain("artifact-image-error")
    expect(html).toContain("unsupported image type")
    expect(html).not.toContain("<img ")
  })

  test("reports a missing local image without breaking the artifact", async () => {
    const html = await renderMarkdown(`![Gone](${join(cacheRoot, "missing.png")})`)
    expect(html).toContain("artifact-image-error")
    expect(html).toContain("could not read image")
    expect(html).not.toContain("<img ")
  })

  test("reports an oversized image", async () => {
    const path = join(cacheRoot, "huge.png")
    writeFileSync(path, Buffer.concat([Buffer.from(PNG, "base64"), Buffer.alloc(MAX_IMAGE_BYTES)]))
    const html = await renderMarkdown(`![Huge](${path})`)
    expect(html).toContain("artifact-image-error")
    expect(html).toContain("over the 100000 byte limit")
    expect(html).not.toContain("<img ")
  })

  test("leaves remote image URLs untouched", async () => {
    const html = await renderMarkdown("![Remote](https://example.com/chart.png)")
    expect(html).toContain("https://example.com/chart.png")
    expect(html).not.toContain('class="artifact-image"')
    expect(html).not.toContain("data:image")
  })

  test("keeps plain Markdown unchanged", async () => {
    const html = await renderMarkdown("# Plain\n\nJust text.")
    expect(html).toContain("<h1>Plain</h1>")
    expect(html).not.toContain("<figure")
    expect(html).not.toContain("data:image")
  })

  test("still renders Mermaid fences alongside images", async () => {
    const path = join(cacheRoot, "with-mermaid.png")
    writeFileSync(path, Buffer.from(PNG, "base64"))
    const fence = String.fromCharCode(96).repeat(3)
    const markdown = `![Chart](${path})\n\n${fence}mermaid\nflowchart LR\n  A --> B\n${fence}`
    const html = await renderMarkdown(markdown)
    expect(html).toContain("data:image/png;base64,")
    expect(html).toContain("<figcaption>Chart</figcaption>")
    expect(html).toContain("ondine-flowchart")
    expect(html).toContain("<svg")
  })
})

describe("artifact charts", () => {
  const spec = (extra: Record<string, unknown> = {}) =>
    JSON.stringify({
      title: "Revenue <by> region",
      data: { values: [{ region: "North", revenue: 28, year: "2025" }, { region: "South", revenue: 55, year: "2026" }] },
      mark: "bar",
      encoding: { x: { field: "region", type: "nominal" }, y: { field: "revenue", type: "quantitative" }, color: { field: "year" } },
      ...extra,
    })

  test("renders a Vega-Lite fence as a themed SVG in a captioned box", async () => {
    const html = await renderMarkdown(F + "chart\n" + spec() + "\n" + F)
    expect(html).toContain('<figure id="chart1" class="artifact-chart artifact-zoom">')
    expect(html).toContain("<figcaption>Revenue &lt;by&gt; region</figcaption>")
    expect(html).toContain("<svg")
    expect(html).toContain("fill:var(--a-series-1)")
    expect(html).toContain("fill:var(--a-series-2)")
    expect(html).toContain("var(--a-muted)")
    expect(html).not.toMatch(/#c0ffe/)
    expect(html).not.toContain("<script")
    expect(html).toContain(".artifact-chart {")
  })

  test("numbers several charts in order", async () => {
    const html = await renderMarkdown([1, 2].map(() => F + "chart\n" + spec() + "\n" + F).join("\n\n"))
    expect([...html.matchAll(/<figure id="(chart\d)"/g)].map((match) => match[1])).toEqual(["chart1", "chart2"])
  })

  test("refuses to load data from URLs", async () => {
    const html = await renderMarkdown(F + "chart\n" + spec({ data: { url: "https://example.com/data.json" } }) + "\n" + F)
    expect(html).toContain("artifact-chart-error")
    expect(html).toContain("inline data")
  })

  test("contains invalid JSON in a visible error block", async () => {
    const html = await renderMarkdown(F + "chart\n{ nope\n" + F)
    expect(html).toContain("artifact-chart-error")
    expect(html).not.toContain("<svg")
  })
})

describe("artifact layout", () => {
  test("Markdown tables are wrapped in a scroll container", async () => {
    const html = await renderMarkdown("| a | b |\n|---|---|\n| 1 | 2 |")
    expect(html).toContain('<div class="artifact-table"><table>')
    expect(html).toContain("</table></div>")
  })

  test("tables scroll inside themselves and small screens get tighter spacing", () => {
    const css = stylesheet()
    expect(css).toContain(".artifact-table { max-width: 100%; overflow-x: auto;")
    expect(css).toContain(":not(.artifact-table) > table { display: block; max-width: 100%; overflow-x: auto; }")
    expect(css).toContain("@media (max-width: 40rem)")
  })
})

describe("artifact lightbox", () => {
  test("diagrams and charts open full screen through their own fragment", async () => {
    const html = await renderMarkdown(F + "mermaid\nflowchart LR\n  A --> B\n" + F)
    expect(html).toContain('<a id="mermaid1-at" class="artifact-zoom-anchor"></a><figure id="mermaid1"')
    expect(html).toContain('<a class="artifact-zoom-open" href="#mermaid1" aria-label="Expand"></a>')
    expect(html).toContain('<a class="artifact-zoom-close" href="#mermaid1-at" aria-label="Close">')
    expect(html).toContain(".artifact-zoom:target {")
    expect(html).not.toContain("<script")
  })

  test("error blocks and plain pages get no lightbox", async () => {
    const broken = await renderMarkdown(F + "mermaid\nflowchart LR\n  A -->\n" + F)
    expect(broken).not.toContain("artifact-zoom")
    expect(await renderMarkdown("# Plain")).not.toContain("artifact-zoom")
  })
})
