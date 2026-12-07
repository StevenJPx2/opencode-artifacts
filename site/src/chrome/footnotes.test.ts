import { expect, test } from "vite-plus/test"
import { renderStandalone } from "../../test/worker.ts"
import { findChrome, framesPage, runInChrome } from "../render/layout-harness.ts"

const chrome = findChrome()

const INSPECT = String.raw`
addEventListener("load", async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  const doc = document.querySelector("iframe").contentDocument
  const cards = [...doc.querySelectorAll("ui-hover-card")]
  document.getElementById("result").textContent = JSON.stringify({
    cards: cards.map((card) => card.querySelector(".artifact-footnote-card").textContent.trim()),
    links: cards.map((card) => card.querySelector("a[data-footnote-ref]").getAttribute("href")),
    hidden: cards.every((card) => card.querySelector(".artifact-footnote-card").hidden),
  })
})
`

test.skipIf(!chrome)("footnote marks preview their note in a hover card and still link to it", async () => {
  const html = await renderStandalone("A claim.[^a] Another.[^b]\n\n[^a]: First **note**.\n[^b]: Second note.")
  const result = JSON.parse(
    await runInChrome(chrome ?? "", framesPage([{ attributes: 'style="width:800px;height:600px"', html }], INSPECT), { crossOrigin: true }),
  )
  expect(result).toEqual({ cards: ["First note.", "Second note."], links: ["#user-content-fn-a", "#user-content-fn-b"], hidden: true })
})
