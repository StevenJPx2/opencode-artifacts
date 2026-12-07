import { describe, expect, test } from "vite-plus/test"
import { renderStandalone } from "../../test/worker.ts"
import { findChrome, framesPage, runInChrome } from "../render/layout-harness.ts"
import { compareCells } from "./compare-cells.ts"

const chrome = findChrome()

// Item 1..30, amounts that sort differently as text and as numbers, three teams.
const bigTable =
  "| Name | Amount | Team |\n|---|---|---|\n" +
  Array.from(
    { length: 30 },
    (_, i) => "| item " + (i + 1) + " | " + ((i * 7919) % 2000).toLocaleString("en-US") + " | team " + "abc"[i % 3] + " |",
  ).join("\n")
const smallTable = "| a | b |\n|---|---|\n| 1 | 2 |\n| 3 | 4 |\n| 5 | 6 |"

// Runs in the harness page: drives the frame's controls like a reader and records what shows.
const DRIVE = String.raw`
addEventListener("load", () => {
  try {
  const doc = document.querySelector("iframe").contentDocument
  const grid = doc.querySelector(".artifact-grid")
  const type = (input, value) => { input.value = value; input.dispatchEvent(new doc.defaultView.Event("input")) }
  const visible = () => [...grid.querySelectorAll("tbody tr")].map((row) => row.cells[0].textContent.trim())
  const amounts = () => [...grid.querySelectorAll("tbody tr")].map((row) => row.cells[1].textContent.trim())
  const state = () => ({ count: grid.querySelector(".artifact-grid-count").textContent, page: grid.querySelector(".artifact-grid-page-number").textContent, pager: !grid.querySelector(".artifact-grid-pager").hidden, rows: visible().length })
  const search = grid.querySelector(".artifact-grid-bar input")
  const columnFilters = grid.querySelectorAll(".artifact-grid-filters input")
  const sortAmount = grid.querySelectorAll(".artifact-grid-sort")[1]
  const steps = {}
  steps.grids = doc.querySelectorAll(".artifact-grid").length
  steps.plainTables = doc.querySelectorAll(".artifact-table > table").length
  steps.initial = state()
  doc.querySelector(".artifact-grid-pager button:last-child").click()
  steps.nextPage = { ...state(), first: visible()[0] }
  doc.querySelector(".artifact-grid-pager button").click()
  type(search, "team b")
  steps.search = state()
  type(search, "")
  type(columnFilters[0], "item 1")
  steps.column = { ...state(), names: visible() }
  type(columnFilters[0], "")
  sortAmount.click()
  steps.ascending = { first: amounts().slice(0, 3), sort: sortAmount.parentElement.getAttribute("aria-sort") }
  sortAmount.click()
  steps.descending = { first: amounts().slice(0, 3), sort: sortAmount.parentElement.getAttribute("aria-sort") }
  document.getElementById("result").textContent = JSON.stringify(steps)
  } catch (error) {
    document.getElementById("result").textContent = JSON.stringify({ error: String(error && error.stack || error) })
  }
})
`

describe("interactive tables", () => {
  test("cells sort as numbers when both are numbers, else in natural text order", () => {
    expect(["1,200", "950", "-3", "12%"].sort(compareCells)).toEqual(["-3", "12%", "950", "1,200"])
    expect(["item 10", "item 2", "", "Item 1"].sort(compareCells)).toEqual(["Item 1", "item 2", "item 10", ""])
  })

  test.skipIf(!chrome)("tables with 6+ rows filter, sort and page; smaller ones stay plain", async () => {
    // A srcdoc copy, since the page refuses to be framed; crossOrigin lets its module script load
    // from the Worker without CORS headers.
    const html = await renderStandalone(bigTable + "\n\n" + smallTable)
    const frame = { attributes: 'style="width:1024px;height:900px"', html }
    const steps = JSON.parse(await runInChrome(chrome ?? "", framesPage([frame], DRIVE), { crossOrigin: true }))
    const amounts = Array.from({ length: 30 }, (_, i) => (i * 7919) % 2000).sort((a, b) => a - b)
    const format = (values: number[]) => values.map((value) => value.toLocaleString("en-US"))

    expect(steps.error).toBeUndefined()
    expect(steps.grids).toBe(1)
    expect(steps.plainTables).toBe(2)
    expect(steps.initial).toEqual({ count: "30 rows", page: "page 1/2", pager: true, rows: 25 })
    expect(steps.nextPage).toEqual({ count: "30 rows", page: "page 2/2", pager: true, rows: 5, first: "item 26" })
    expect(steps.search).toEqual({ count: "10 of 30 rows", page: "page 1/1", pager: false, rows: 10 })
    expect(steps.column.count).toBe("11 of 30 rows")
    expect(steps.column.names).toEqual(["item 1", ...Array.from({ length: 10 }, (_, i) => "item " + (i + 10))])
    expect(steps.ascending).toEqual({ first: format(amounts.slice(0, 3)), sort: "ascending" })
    expect(steps.descending).toEqual({ first: format(amounts.slice(-3).reverse()), sort: "descending" })
  })
})
