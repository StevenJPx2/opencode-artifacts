import { expect, test } from "vite-plus/test"
import { publish } from "../test/worker.ts"
import { describeBody } from "./og.ts"

const meta = (html: string, key: string) => new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`).exec(html)?.[1]

test("pages carry link-preview tags, stay out of search, and serve their preview image", async () => {
  const { url, html } = await publish("# Heading\n\nThe **first** paragraph & more.\n\nSecond.", {
    title: "Preview me",
    theme: "catppuccin",
  })
  expect(meta(html, "description")).toBe("The first paragraph &amp; more.")
  expect(meta(html, "og:title")).toBe("Preview me")
  const path = new URL(url).pathname
  expect(new URL(meta(html, "og:url") ?? "").pathname).toBe(path)
  expect(meta(html, "twitter:card")).toBe("summary_large_image")
  expect(meta(html, "robots")).toBe("noindex, nofollow")
  expect(meta(html, "theme-color")).toBe("#1e1e2e")
  const image = meta(html, "og:image") ?? ""
  expect(new URL(image).pathname).toBe(path + "/og.png")
  expect(meta(html, "twitter:image")).toBe(image)
  expect((await fetch(url)).headers.get("x-robots-tag")).toBe("noindex, nofollow")

  const png = await fetch(url + "/og.png" + new URL(image).search)
  expect(png.status).toBe(200)
  expect(png.headers.get("content-type")).toBe("image/png")
  const bytes = new Uint8Array(await png.arrayBuffer())
  const view = new DataView(bytes.buffer)
  expect([view.getUint32(16), view.getUint32(20)]).toEqual([1200, 630])
}, 60_000)

test("descriptions come from the first paragraph and are cut at a word", () => {
  expect(describeBody("<h1>Title</h1><p>Hello <a href=x>there</a> &amp; &#x26;&#38; welcome.</p><p>No.</p>")).toBe(
    "Hello there & && welcome.",
  )
  expect(describeBody("<table></table>")).toBe("")
  const long = describeBody("<p>" + "word ".repeat(60) + "</p>")
  expect(long.length).toBeLessThanOrEqual(160)
  expect(long.endsWith("word…")).toBe(true)
})

test("a page's Markdown source is served at /<id>.md and pointed to from the page", async () => {
  const markdown = "# Source\n\nSome *text*."
  const { url, html } = await publish(markdown)
  const path = new URL(url).pathname
  expect(html).toContain(`<link rel="alternate" type="text/markdown" href="${path}.md"`)
  expect(html).toMatch(new RegExp(`<!-- For agents: [^>]*${path}\\.md \\(text/markdown\\)\\. -->`))
  const source = await fetch(url + ".md")
  expect(source.status).toBe(200)
  expect(source.headers.get("content-type")).toBe("text/markdown; charset=utf-8")
  expect(await source.text()).toBe(markdown)
  expect((await fetch(url.replace(/\/[^/]+$/, "/zzzzzz.md"))).status).toBe(404)
})
