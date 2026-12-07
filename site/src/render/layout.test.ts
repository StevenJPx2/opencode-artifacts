import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { deflateSync } from "node:zlib"
import { renderStandalone as renderMarkdown } from "../../test/worker.ts"
import { EXTENSIONS } from "./extensions/index.ts"
import { findChrome, findOverflows, VIEWPORT_WIDTHS, type LayoutCase, type Overflow } from "./layout-harness.ts"
import { THEME_NAMES } from "./theme.ts"

// Every artifact must fit the screen at every width in VIEWPORT_WIDTHS: wide content scrolls or
// wraps inside itself, it never widens the page. Each extension must register a worst-case
// fixture below; a new extension without one fails "every extension has a layout fixture".

const F = String.fromCharCode(96).repeat(3)
const fixtureRoot = mkdtempSync(join(tmpdir(), "artifact-layout-fixtures-"))

afterAll(() => rmSync(fixtureRoot, { recursive: true, force: true }))

function crc32(bytes: Uint8Array): number {
  let crc = ~0
  for (const byte of bytes) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
  }
  return ~crc >>> 0
}

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, "ascii"), data])
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE(crc32(body), 8 + data.length)
  return out
}

// A grey PNG much wider than any phone, small enough to embed.
function widePng(width: number, height: number): Buffer {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 0, 0, 0, 0], 8)
  const rows = Buffer.alloc((width + 1) * height, 0x80)
  for (let row = 0; row < height; row++) rows[row * (width + 1)] = 0
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ])
}

const LONG_WORD = "supercalifragilistic".repeat(12)
const LONG_URL = "https://example.com/" + "a-very-long-path-segment/".repeat(10) + "?q=" + "x".repeat(80)

const manyColumns = (columns: number) =>
  "| " +
  Array.from({ length: columns }, (_, i) => "column " + i).join(" | ") +
  " |\n" +
  "|" +
  "---|".repeat(columns) +
  "\n" +
  "| " +
  Array.from({ length: columns }, (_, i) => (i === 3 ? "a long note that keeps going and going and going" : "value " + i)).join(" | ") +
  " |"

const wideMermaid =
  "flowchart LR\n" + Array.from({ length: 14 }, (_, i) => "  N" + i + "[Step number " + i + "] --> N" + (i + 1)).join("\n")

// Worst-case Markdown for each extension, keyed by extension name.
const EXTENSION_FIXTURES: Record<string, () => string> = {
  mermaid: () => F + "mermaid\n" + wideMermaid + "\n" + F,
  embeds: () => '<iframe src="https://example.com/' + LONG_WORD + '" width="2000"></iframe>',
  code: () =>
    F + "python\n" + ("x = " + "[1, 2, 3] + ".repeat(40) + "[]\n").repeat(3) + F + "\n\n" + F + "\n" + "unlabelled".repeat(40) + "\n" + F,
  "local-images": () => {
    const path = join(fixtureRoot, "wide.png")
    writeFileSync(path, widePng(2400, 40))
    return "![A wide image](" + path + ")"
  },
}

// Built-in Markdown elements that commonly push pages wider.
const ELEMENT_FIXTURES: Record<string, string> = {
  "wide table": manyColumns(14),
  // Six or more rows with dates, categories and numbers: range filters, value chips and grouping.
  "interactive table":
    "| Date | Company | Status | Amount | Notes |\n|---|---|---|---|---|\n" +
    Array.from(
      { length: 30 },
      (_, i) =>
        "| 11-" +
        String((i % 9) + 10) +
        " | Company " +
        i +
        " | " +
        ["Awaiting reply", "Rejected", "Interview in progress"][i % 3] +
        " | " +
        i * 1234 +
        " | " +
        LONG_WORD.slice(0, 60) +
        " |",
    ).join("\n"),
  "long word": "# " + LONG_WORD + "\n\n" + LONG_WORD,
  "long link": "[" + LONG_URL + "](" + LONG_URL + ") and a bare " + LONG_URL,
  "inline code": "Run " + F.slice(0, 1) + LONG_WORD + F.slice(0, 1) + " now.",
  "code block": F + "ts\nconst value = " + JSON.stringify(LONG_WORD) + " // " + LONG_WORD + "\n" + F,
  blockquote: "> " + LONG_WORD,
  "nested list": "- one\n  - two\n    - three\n      - " + LONG_WORD,
}

async function buildCases(): Promise<LayoutCase[]> {
  const markdown = [
    ...Object.entries(EXTENSION_FIXTURES).map(([name, fixture]) => ["extension: " + name, fixture()] as const),
    ...Object.entries(ELEMENT_FIXTURES).map(([name, fixture]) => ["element: " + name, fixture] as const),
  ]
  const cases: LayoutCase[] = []
  for (const [name, source] of markdown) cases.push({ name, html: await renderMarkdown(source) })
  for (const theme of THEME_NAMES) {
    cases.push({ name: "theme: " + theme, html: await renderMarkdown(Object.values(ELEMENT_FIXTURES).join("\n\n"), { theme }) })
  }
  const longHeadings = ["# " + "Overlong title ".repeat(12), "## " + "Unbroken".repeat(30), "### Third level", "## Short"].join(
    "\n\ntext\n\n",
  )
  const withRail = await renderMarkdown(longHeadings, { title: "Title ".repeat(30) })
  cases.push({ name: "scrollspy: long headings", html: withRail })
  cases.push({
    name: "scrollspy: sheet open",
    html: withRail.replace('<details class="artifact-sheet">', '<details class="artifact-sheet" open>'),
  })
  cases.push({
    name: "raw html: bare wide table",
    html: await renderMarkdown("<table><tr>" + "<td>cell value</td>".repeat(30) + "</tr></table>"),
  })
  return cases
}

const chrome = findChrome()
const CASE_NAMES = [
  ...Object.keys(EXTENSION_FIXTURES).map((name) => "extension: " + name),
  ...Object.keys(ELEMENT_FIXTURES).map((name) => "element: " + name),
  ...THEME_NAMES.map((theme) => "theme: " + theme),
  "raw html: bare wide table",
]

describe("artifact layout fits the screen", () => {
  test("every extension has a layout fixture", () => {
    expect(Object.keys(EXTENSION_FIXTURES).sort()).toEqual(EXTENSIONS.map((extension) => extension.name).sort())
  })

  if (!chrome) {
    test.skip("Chrome not found; set CHROME_PATH to run layout checks", () => {})
    return
  }

  const overflows = new Map<string, Overflow[]>()

  beforeAll(async () => {
    for (const overflow of await findOverflows(chrome, await buildCases())) {
      overflows.set(overflow.case, [...(overflows.get(overflow.case) ?? []), overflow])
    }
  }, 120_000)

  test("the harness detects a page that is too wide", async () => {
    const canary = {
      name: "canary",
      html: '<!doctype html><meta name="viewport" content="width=device-width"><div style="width:2000px">too wide</div>',
    }
    const found = await findOverflows(chrome, [canary], [375])
    expect(found).toHaveLength(1)
    expect(found[0]?.offenders).toContain("div")
  }, 60_000)

  for (const name of CASE_NAMES) {
    test(name + " fits at " + VIEWPORT_WIDTHS.join(", ") + "px", () => {
      expect(overflows.get(name) ?? []).toEqual([])
    })
  }
})
