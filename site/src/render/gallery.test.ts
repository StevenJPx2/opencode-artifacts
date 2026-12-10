import { describe, expect, test } from "vite-plus/test"
import { renderBody } from "./render.ts"

const PNG = { data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC" }
const images = { "a.png": PNG, "b.png": PNG, "c.png": PNG }
const F = String.fromCharCode(96).repeat(3)
const render = async (markdown: string): Promise<string> => (await renderBody(markdown, images)).body
const galleries = (html: string): (string | undefined)[] =>
  Array.from(html.matchAll(/<figure id="[^"]+" class="[^"]*?"(?: data-gallery="([^"]+)")?/g), (match) => match[1])

describe("adjacent expandable figures", () => {
  test("images with nothing between them become a carousel and a gallery", async () => {
    const html = await render("![A](a.png)\n![B](b.png) ![C](c.png)\n")
    expect(html.match(/artifact-carousel/g)).toHaveLength(1)
    expect(galleries(html)).toEqual(["g1", "g1", "g1"])
  })

  test("figures separated by blank lines stay stacked but share a gallery", async () => {
    const html = await render(`![A](a.png)\n\n${F}mermaid\nflowchart LR\n  A --> B\n${F}\n\n![C](c.png)\n`)
    expect(html).not.toContain("artifact-carousel")
    expect(html).not.toContain("<p></p>")
    expect(galleries(html)).toEqual(["g1", "g1", "g1"])
  })

  test("text between figures ends the group", async () => {
    const html = await render("![A](a.png)\n\nwords\n\n![B](b.png)\n\n![C](c.png)\n")
    expect(galleries(html)).toEqual([undefined, "g1", "g1"])
  })

  test("the images of one table row form a gallery", async () => {
    const html = await render("| Slide | Before | After |\n|---|---|---|\n| 1 | ![](a.png) | ![](b.png) |\n| 2 | ![](c.png) | text |\n")
    expect(galleries(html)).toEqual(["g1", "g1", undefined])
  })

  test("an image in a sentence is left alone", async () => {
    const html = await render("see ![A](a.png) here\n\n![B](b.png)\n")
    expect(galleries(html)).toEqual([undefined, undefined])
  })
})
