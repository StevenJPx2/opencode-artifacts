import { describe, expect, test } from "vite-plus/test"
import { publish } from "../test/worker.ts"

const htmlTag = (html: string): string => /<html[^>]*>/.exec(html)?.[0] ?? ""

describe("view modes", () => {
  test("a page opens in the reading view unless published with another", async () => {
    const { html } = await publish("# A\n\n## B\n")
    expect(htmlTag(html)).toContain('data-view="reading"')
  })

  test("a page published with view opens in it, and ?view= overrides that", async () => {
    const { url, html } = await publish("# A\n\n## B\n", { view: "slides" })
    expect(htmlTag(html)).toContain('data-view="slides"')
    expect(htmlTag(html)).toContain('data-page-view="slides"')
    expect(htmlTag(await (await fetch(url + "?view=markdown")).text())).toContain('data-view="markdown"')
  })

  test("an unknown view is ignored", async () => {
    const { url, html } = await publish("# A\n", { view: "carousel" })
    expect(htmlTag(html)).toContain('data-view="reading"')
    expect(htmlTag(await (await fetch(url + "?view=nope")).text())).toContain('data-view="reading"')
  })
})
