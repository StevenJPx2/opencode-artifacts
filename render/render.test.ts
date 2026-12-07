import { afterAll, describe, expect, test } from "vite-plus/test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { renderMarkdown, renderPage } from "./document.ts"
import { extensionStyles, remarkExtensions, type Extension, type Problem } from "./extension.ts"
import { MAX_IMAGE_BYTES } from "./extensions/image.ts"
import { MAX_MERMAID_SOURCE_CHARS } from "./extensions/mermaid.ts"
import { THEME_NAMES, isThemeName, resolveTheme, stylesheet, themeVariables } from "./theme.ts"

const F = String.fromCharCode(96).repeat(3)
const cacheRoot = mkdtempSync(join(tmpdir(), "opencode-artifacts-render-"))

afterAll(() => {
  rmSync(cacheRoot, { recursive: true, force: true })
})

describe("artifact themes", () => {
  test("every palette is in every page, selected by data-palette and data-mode", async () => {
    const css = stylesheet()
    for (const family of ["gruvbox", "catppuccin", "tokyo-night"]) {
      expect(css).toContain(':root[data-palette="' + family + '"][data-mode="auto"]')
    }
    expect(css).toContain('@media (prefers-color-scheme: light) {\n:root[data-palette="gruvbox"][data-mode="auto"]')
    const html = await renderMarkdown("x", { theme: "catppuccin-light" })
    expect(html).toMatch(/<html[^>]*data-palette="catppuccin"[^>]*data-mode="light"/)
  })

  test("theme names resolve to a family and mode", () => {
    expect(resolveTheme("gruvbox")).toEqual({ family: "gruvbox", mode: "auto" })
    expect(resolveTheme("catppuccin-light")).toEqual({ family: "catppuccin", mode: "light" })
    expect(resolveTheme("tokyo-night")).toEqual({ family: "tokyo-night", mode: "dark" })
    expect(THEME_NAMES).toEqual([
      "gruvbox",
      "gruvbox-dark",
      "gruvbox-light",
      "catppuccin",
      "catppuccin-dark",
      "catppuccin-light",
      "tokyo-night",
      "tokyo-night-dark",
    ])
  })

  test("every palette role becomes a variable the base styles can use", async () => {
    const variables = themeVariables()
    for (const role of ["--a-fg-strong", "--a-border-strong", "--a-link-hover", "--a-danger"]) {
      expect(variables).toContain(role)
    }
    expect(isThemeName("gruvbox-light")).toBe(true)
    expect(isThemeName("tokyo-night")).toBe(true)
    expect(isThemeName("tokyo-night-light")).toBe(false)
    expect(isThemeName("nord")).toBe(false)
    expect(isThemeName("toString")).toBe(false)
  })

  test("documents pick their theme", async () => {
    expect(await renderMarkdown("x", { theme: "gruvbox-light" })).toContain("--a-bg: #fbf1c7")
  })
})

describe("artifact code blocks", () => {
  test("highlights known languages with every palette's colours and offers a copy button", async () => {
    const html = await renderMarkdown(F + "ts\nconst a = 1 < 2\n" + F)
    expect(html).toContain('<span class="artifact-code-lang">ts</span>')
    expect(html).toContain('class="artifact-copy" hidden')
    for (const key of ["gruvbox-dark", "gruvbox-light", "catppuccin-light", "tokyo-night-dark"]) {
      expect(html).toContain("--hls-" + key + ":")
    }
    expect(html).toContain(':root[data-palette="tokyo-night"][data-mode="dark"] .highlights span')
  })

  test("unknown or missing languages stay plain, escaped code", async () => {
    const html = await renderMarkdown(F + "nosuchlang\n<b>x</b>\n" + F + "\n\n" + F + "\nplain\n" + F)
    expect(html).toContain('<pre class="highlights"><code>&#x3C;b>x&#x3C;/b></code></pre>')
    expect(html).toContain('<pre class="highlights"><code>plain</code></pre>')
  })
})

describe("artifact extensions", () => {
  const shout: Extension = {
    name: "shout",
    fences: { shout: (source, ctx) => '<p id="' + ctx.nextId("shout") + '" class="shout">' + source.trim().toUpperCase() + "</p>" },
    styles: ".shout { color: var(--a-accent); }",
  }
  const code = (lang: string | null, value: string) => ({ type: "code", lang, value })

  // The remark plugin runs on the Markdown tree, so it is tested on one directly.
  async function transform(children: { type: string }[], extensions: Extension[]) {
    const tree = { type: "root", children }
    await remarkExtensions(extensions)()(tree)
    return tree.children
  }

  test("a fence handler receives the raw source, in document order", async () => {
    const out = await transform([code("shout", "a < b & c"), code("shout", "again")], [shout])
    expect(out).toEqual([
      { type: "html", value: '<p id="shout1" class="shout">A < B & C</p>' },
      { type: "html", value: '<p id="shout2" class="shout">AGAIN</p>' },
    ])
  })

  test("fences no extension claims are left alone, or go to the code handler", async () => {
    expect(await transform([code("js", "let a = 1")], [shout])).toEqual([code("js", "let a = 1")])
    const plain: Extension = { name: "plain", code: (source, lang) => "<pre>" + lang + ":" + source + "</pre>" }
    expect(await transform([code("js", "let a = 1")], [shout, plain])).toEqual([{ type: "html", value: "<pre>js:let a = 1</pre>" }])
  })

  test("problems an extension reports carry the block's line in the Markdown", async () => {
    const failing: Extension = { name: "failing", fences: { bad: (_source, ctx) => (ctx.report("nope", "bad1"), "<p>error</p>") } }
    const problems: Problem[] = []
    const tree = { type: "root", children: [{ ...code("bad", "x"), position: { start: { line: 7 } } }] }
    await remarkExtensions([failing], problems)()(tree)
    expect(problems).toEqual([{ line: 7, block: "bad1", message: "nope" }])
  })

  test("a real build reports every block that rendered as an error box, with its line", async () => {
    const markdown = [
      "# Problems", // 1
      "", // 2
      F + "mermaid", // 3
      "flowchart LR", // 4
      "  A -->", // 5
      F, // 6
      "", // 7
      F + "chart", // 8
      '{ "data": { "url": "https://example.com/x.csv" }, "mark": "bar" }', // 9
      F, // 10
      "", // 11
      "![missing](" + join(cacheRoot, "missing.png") + ")", // 12
      "", // 13
      "![remote](https://example.com/x.png)", // 14
      "", // 15
      F + "mermaid\nflowchart LR\n  A --> B\n" + F, // 16: fine
    ].join("\n")
    const { problems } = await renderPage(markdown)
    expect(problems.map(({ line, block }) => [line, block])).toEqual([
      [3, "mermaid1"],
      [8, "chart1"],
      [12, "image1"],
      [14, undefined],
    ])
    expect(problems[0]?.message).toContain("Parse error")
    expect(problems[1]?.message).toContain("inline data")
    expect(problems[2]?.message).toContain("could not read image")
    expect(problems[3]?.message).toContain("remote image https://example.com/x.png is not loaded")
    expect((await renderPage("# Clean")).problems).toEqual([])
  })

  test("only extension styles are collected", () => {
    expect(extensionStyles([shout, { name: "bare" }])).toEqual([".shout { color: var(--a-accent); }"])
  })
})

describe("artifact Mermaid fences", () => {
  const diagram = "flowchart LR\n  A --> B"

  test("renders one fence as an inline SVG figure", async () => {
    const html = await renderMarkdown(`# Diagram

\`\`\`mermaid
${diagram}
\`\`\``)
    expect(html).toMatch(/<h1[^>]*>Diagram<\/h1>/)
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
    expect(html).toContain("mermaid")
    expect(html).not.toContain("<svg")
  })

  test("contains invalid syntax in a visible error block", async () => {
    const html = await renderMarkdown(F + "mermaid\nflowchart LR\n  A -->\n" + F)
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
    expect(html).toMatch(/<h1[^>]*>Plain<\/h1>/)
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
    expect(html).toContain('alt="Sales by region"')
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
    expect(html).toContain('<figcaption>&#x3C;b>&#x26; "x"&#x3C;/b></figcaption>')
    expect(html).toContain('alt="<b>&#x26; &#x22;x&#x22;</b>"')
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
    expect(html).toMatch(/<h1[^>]*>Plain<\/h1>/)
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
      data: {
        values: [
          { region: "North", revenue: 28, year: "2025" },
          { region: "South", revenue: 55, year: "2026" },
        ],
      },
      mark: "bar",
      encoding: { x: { field: "region", type: "nominal" }, y: { field: "revenue", type: "quantitative" }, color: { field: "year" } },
      ...extra,
    })

  test("renders a Vega-Lite fence as a themed SVG in a captioned box", async () => {
    const html = await renderMarkdown(F + "chart\n" + spec() + "\n" + F)
    expect(html).toContain('<figure id="chart1" class="artifact-chart artifact-zoom">')
    expect(html).toContain("<figcaption>Revenue &#x3C;by> region</figcaption>")
    expect(html).toContain("<svg")
    expect(html).toContain("fill:var(--a-series-1)")
    expect(html).toContain("fill:var(--a-series-2)")
    expect(html).toContain("var(--a-muted)")
    expect(html).not.toMatch(/#c0ffe/)
    // Content stays script-free; only the page chrome carries scripts.
    expect(html.slice(html.indexOf("<main"), html.indexOf("</main>"))).not.toContain("<script")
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
    // Content stays script-free; only the page chrome carries scripts.
    expect(html.slice(html.indexOf("<main"), html.indexOf("</main>"))).not.toContain("<script")
  })

  test("error blocks and plain pages get no lightbox", async () => {
    const broken = await renderMarkdown(F + "mermaid\nflowchart LR\n  A -->\n" + F)
    expect(broken).not.toContain('class="artifact-zoom-open"')
    expect(await renderMarkdown("# Plain")).not.toContain('class="artifact-zoom-open"')
  })
})
