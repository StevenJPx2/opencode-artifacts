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
  test("the default theme follows the reader's light/dark setting", () => {
    const css = stylesheet()
    expect(css).toContain("color-scheme: light dark")
    expect(css).toContain("--a-bg: #282828")
    expect(css).toMatch(/@media \(prefers-color-scheme: light\) \{\n:root \{[^}]*--a-bg: #fbf1c7/)
  })

  test("single-scheme themes pin one palette", () => {
    const dark = stylesheet("gruvbox-dark")
    expect(dark).toContain("color-scheme: dark;")
    expect(dark).not.toContain("prefers-color-scheme")
    const light = stylesheet("gruvbox-light")
    expect(light).toContain("color-scheme: light;")
    expect(light).toContain("--a-bg: #fbf1c7")
    expect(light).not.toContain("--a-bg: #282828")
  })

  test("every palette role becomes a variable the base styles can use", () => {
    const variables = themeVariables(THEMES.gruvbox)
    for (const role of ["--a-fg-strong", "--a-border-strong", "--a-link-hover", "--a-danger"]) {
      expect(variables).toContain(role)
    }
    expect(isThemeName("gruvbox-light")).toBe(true)
    expect(isThemeName("solarized")).toBe(false)
    expect(isThemeName("toString")).toBe(false)
  })

  test("documents pick their theme, and custom styles replace the stylesheet", () => {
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

  test("a fence handler receives the unescaped source and adds its styles once used", () => {
    const result = applyExtensions(Bun.markdown.html(F + "shout\na < b & c\n" + F + "\n\n" + F + "shout\nagain\n" + F), [shout])
    expect(result.html).toContain('<p id="shout1" class="shout">A < B & C</p>')
    expect(result.html).toContain('id="shout2"')
    expect(result.styles).toEqual([".shout { color: var(--a-accent); }"])
  })

  test("unused extensions add no styles and leave other fences alone", () => {
    const result = applyExtensions(Bun.markdown.html(F + "js\nlet a = 1\n" + F), [shout])
    expect(result.html).toContain('<code class="language-js">')
    expect(result.styles).toEqual([])
  })

  test("renderMarkdown accepts a custom extension list", () => {
    const html = renderMarkdown(F + "shout\nhi\n" + F, {}, [shout])
    expect(html).toContain('class="shout">HI</p>')
    expect(html).toContain(".shout { color: var(--a-accent); }")
  })
})

describe("artifact Mermaid fences", () => {
  const diagram = "flowchart LR\n  A --> B"

  test("renders one fence as an inline SVG figure", () => {
    const html = renderMarkdown(`# Diagram

\`\`\`mermaid
${diagram}
\`\`\``)
    expect(html).toContain("<h1>Diagram</h1>")
    expect(html).toContain('id="mermaid1" class="artifact-mermaid" data-diagram="mermaid1"')
    expect(html).toContain("<svg")
    expect(html).toContain("ondine-flowchart")
    expect(html).toContain("</svg>")
    expect(html).not.toContain("```mermaid")
  })

  test("gives two fences unique ids", () => {
    const html = renderMarkdown(`\`\`\`mermaid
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

  test("themes diagrams with the artifact palette", () => {
    const html = renderMarkdown(F + "mermaid\n" + diagram + "\n" + F)
    expect(html).toContain("--ondine-bg: var(--a-bg)")
    expect(html).toContain("--a-bg: #282828")
  })

  test("leaves a mermaid example nested inside another fence alone", () => {
    const html = renderMarkdown(F + F + "markdown\n" + F + "mermaid\n" + diagram + "\n" + F + "\n" + F + F)
    expect(html).toContain('class="language-markdown"')
    expect(html).not.toContain("<svg")
    expect(html).not.toContain(".ondine {")
  })

  test("contains invalid syntax in a visible error block", () => {
    const html = renderMarkdown("\`\`\`mermaid\nflowchart LR\n  A -->\n\`\`\`")
    expect(html).toContain("artifact-mermaid-error")
    expect(html).toContain("Parse error")
    expect(html).not.toContain("<svg")
  })

  test("contains oversized source in a visible error block", () => {
    const source = `flowchart LR\n  A[${"x".repeat(MAX_MERMAID_SOURCE_CHARS)}] --> B`
    const html = renderMarkdown(`\`\`\`mermaid\n${source}\n\`\`\``)
    expect(html).toContain("artifact-mermaid-error")
    expect(html).toContain("source exceeds")
    expect(html).not.toContain("<svg")
  })

  test("keeps Markdown without fences unchanged", () => {
    const html = renderMarkdown("# Plain\n\nSome **text** and a [link](https://example.com).")
    expect(html).toContain("<h1>Plain</h1>")
    expect(html).toContain("<strong>text</strong>")
    expect(html).not.toContain("<svg")
    expect(html).not.toContain("<figure")
    expect(html).not.toContain("ondine-flowchart")
  })
})

describe("artifact markdown images", () => {
  const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAF/gL+5gUAAAAASUVORK5CYII="

  test("embeds one local image with its alt text as a caption", () => {
    const path = join(cacheRoot, "chart.png")
    writeFileSync(path, Buffer.from(PNG, "base64"))
    const html = renderMarkdown(`![Sales by region](${path})`)
    expect(html).toContain(`id="image1" class="artifact-image"`)
    expect(html).toContain("data:image/png;base64,")
    expect(html).toContain("alt=\"Sales by region\"")
    expect(html).toContain("<figcaption>Sales by region</figcaption>")
    expect(html).not.toContain('class="artifact-image artifact-image-error"')
  })

  test("embeds several images with unique ids and supports angle-bracket paths", () => {
    const first = join(cacheRoot, "one.png")
    const second = join(cacheRoot, "two.png")
    writeFileSync(first, Buffer.from(PNG, "base64"))
    writeFileSync(second, Buffer.from(PNG, "base64"))
    const html = renderMarkdown(`![First](${first})\n\n![Second](<${second}>)`)
    expect([...html.matchAll(/<figure id="([^"]+)"/g)].map((match) => match[1])).toEqual(["image1", "image2"])
    expect(html.match(/<img /g)?.length).toBe(2)
    expect(html).toContain("<figcaption>First</figcaption>")
    expect(html).toContain("<figcaption>Second</figcaption>")
  })

  test("escapes the caption and alt text", () => {
    const path = join(cacheRoot, "escaped.png")
    writeFileSync(path, Buffer.from(PNG, "base64"))
    const html = renderMarkdown(`![<b>& "x"</b>](<${path}>)`)
    expect(html).toContain("<figcaption>&lt;b&gt;&amp; &quot;x&quot;&lt;/b&gt;</figcaption>")
    expect(html).toContain("alt=\"&lt;b&gt;&amp; &quot;x&quot;&lt;/b&gt;\"")
    expect(html).not.toContain("<figcaption><b>")
  })

  test("rejects unsupported image types", () => {
    const path = join(cacheRoot, "notes.txt")
    writeFileSync(path, "not an image")
    const html = renderMarkdown(`![Notes](${path})`)
    expect(html).toContain("artifact-image-error")
    expect(html).toContain("unsupported image type")
    expect(html).not.toContain("<img ")
  })

  test("reports a missing local image without breaking the artifact", () => {
    const html = renderMarkdown(`![Gone](${join(cacheRoot, "missing.png")})`)
    expect(html).toContain("artifact-image-error")
    expect(html).toContain("could not read image")
    expect(html).not.toContain("<img ")
  })

  test("reports an oversized image", () => {
    const path = join(cacheRoot, "huge.png")
    writeFileSync(path, Buffer.concat([Buffer.from(PNG, "base64"), Buffer.alloc(MAX_IMAGE_BYTES)]))
    const html = renderMarkdown(`![Huge](${path})`)
    expect(html).toContain("artifact-image-error")
    expect(html).toContain("over the 100000 byte limit")
    expect(html).not.toContain("<img ")
  })

  test("leaves remote image URLs untouched", () => {
    const html = renderMarkdown("![Remote](https://example.com/chart.png)")
    expect(html).toContain("https://example.com/chart.png")
    expect(html).not.toContain('class="artifact-image"')
    expect(html).not.toContain("data:image")
  })

  test("keeps plain Markdown unchanged", () => {
    const html = renderMarkdown("# Plain\n\nJust text.")
    expect(html).toContain("<h1>Plain</h1>")
    expect(html).not.toContain("<figure")
    expect(html).not.toContain("data:image")
  })

  test("still renders Mermaid fences alongside images", () => {
    const path = join(cacheRoot, "with-mermaid.png")
    writeFileSync(path, Buffer.from(PNG, "base64"))
    const fence = String.fromCharCode(96).repeat(3)
    const markdown = `![Chart](${path})\n\n${fence}mermaid\nflowchart LR\n  A --> B\n${fence}`
    const html = renderMarkdown(markdown)
    expect(html).toContain("data:image/png;base64,")
    expect(html).toContain("<figcaption>Chart</figcaption>")
    expect(html).toContain("ondine-flowchart")
    expect(html).toContain("<svg")
  })
})
