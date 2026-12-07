import { describe, expect, test } from "vite-plus/test"
import { renderStandalone } from "../../test/worker.ts"
import { findChrome, framesPage, runInChrome } from "../render/layout-harness.ts"

const chrome = findChrome()

// Thirty applications like a job-search log: month-day dates, unique companies, a status category
// and amounts. The first row appears twice, so the table shows it once with ×2.
const STATUSES = ["Awaiting reply", "Rejected", "Interview"]
const rows = Array.from({ length: 30 }, (_, i) => ({
  date: "11-" + String((i % 28) + 1).padStart(2, "0"),
  company: "Company " + (i + 1),
  status: STATUSES[i % 3] ?? "",
  amount: ((i * 7919) % 2000).toLocaleString("en-US"),
}))
const line = (row: (typeof rows)[number]) => "| " + [row.date, row.company, row.status, row.amount].join(" | ") + " |"
const markdown =
  "| Date | Company | Status | Amount |\n|---|---|---|---|\n" +
  [line(rows[0]!), ...rows.map(line)].join("\n") +
  "\n\n| a | b |\n|---|---|\n| 1 | 2 |\n| 3 | 4 |"

// Runs in the harness page: drives the frame's controls like a reader and records what shows.
const DRIVE = String.raw`
addEventListener("load", () => {
  try {
    const doc = document.querySelector("iframe").contentDocument
    const grid = doc.querySelector(".artifact-grid")
    const $ = (selector) => grid.querySelector(selector)
    const $$ = (selector) => [...grid.querySelectorAll(selector)]
    const type = (input, value) => { input.value = value; input.dispatchEvent(new doc.defaultView.Event("input")) }
    const column = (index) => $$("tbody tr:not(.artifact-grid-group)").map((row) => row.cells[index].textContent.trim())
    const count = () => $(".artifact-grid-count").textContent
    const chips = () => $$(".artifact-grid-chip").map((chip) => chip.textContent + (chip.getAttribute("aria-pressed") === "true" ? " *" : ""))
    const rangeInputs = $$(".artifact-grid-range input")
    const steps = { grids: doc.querySelectorAll(".artifact-grid").length, plainTables: doc.querySelectorAll(".artifact-table > table").length }
    steps.initial = { count: count(), copies: $(".artifact-grid-copies").textContent, chips: chips(), rows: column(0).length, page: $(".artifact-grid-page-number").textContent }

    $$(".artifact-grid-chip")[1].click()
    steps.picked = { count: count(), chips: chips(), cell: $(".artifact-grid-picked").textContent, statuses: [...new Set(column(2))] }
    $$(".artifact-grid-chip")[1].click()

    type(rangeInputs[0], "11-10"); type(rangeInputs[1], "11-12")
    steps.dates = { count: count(), dates: [...new Set(column(0))].sort() }
    type(rangeInputs[0], ""); type(rangeInputs[1], "")

    type(rangeInputs[2], "1,500")
    steps.minimum = { count: count(), smallest: Math.min(...column(3).map((value) => Number(value.replaceAll(",", "")))) }
    type(rangeInputs[2], "")

    const groupBy = $(".artifact-grid-group-by")
    steps.groupOptions = [...groupBy.options].map((option) => option.textContent)
    groupBy.value = "2"; groupBy.dispatchEvent(new doc.defaultView.Event("change"))
    steps.grouped = $$(".artifact-grid-group-toggle").map((toggle) => toggle.textContent)
    $$(".artifact-grid-group-toggle")[0].click()
    steps.expanded = { headings: $$(".artifact-grid-group-toggle").map((toggle) => toggle.textContent), rows: column(2).length }
    groupBy.value = ""; groupBy.dispatchEvent(new doc.defaultView.Event("change"))

    $$(".artifact-grid-sort")[0].click()
    steps.byDate = column(0).slice(0, 3)
    document.getElementById("result").textContent = JSON.stringify(steps)
  } catch (error) {
    document.getElementById("result").textContent = JSON.stringify({ error: String((error && error.stack) || error) })
  }
})
`

describe("interactive tables", () => {
  test.skipIf(!chrome)("columns filter by their kind, categories count and group, duplicates merge", async () => {
    // A srcdoc copy, since the page refuses to be framed; crossOrigin lets its module script load
    // from the Worker without CORS headers.
    const html = await renderStandalone(markdown)
    const frame = { attributes: 'style="width:1024px;height:900px"', html }
    const steps = JSON.parse(await runInChrome(chrome ?? "", framesPage([frame], DRIVE), { crossOrigin: true }))

    expect(steps.error).toBeUndefined()
    expect(steps.grids).toBe(1)
    expect(steps.plainTables).toBe(2)
    expect(steps.initial).toEqual({
      count: "30 rows",
      copies: "×2",
      chips: ["Awaiting reply 10", "Rejected 10", "Interview 10"],
      rows: 25,
      page: "page 1/2",
    })
    // Picking a value keeps every value's count: counts reflect the other filters, not this one.
    expect(steps.picked).toEqual({
      count: "10 of 30 rows",
      chips: ["Awaiting reply 10", "Rejected 10 *", "Interview 10"],
      cell: "Rejected",
      statuses: ["Rejected"],
    })
    expect(steps.dates).toEqual({ count: "3 of 30 rows", dates: ["11-10", "11-11", "11-12"] })
    expect(steps.minimum.count).toBe(rows.filter((row) => Number(row.amount.replaceAll(",", "")) >= 1500).length + " of 30 rows")
    expect(steps.minimum.smallest).toBeGreaterThanOrEqual(1500)
    // Dates repeat (11-01 and 11-02 twice) and statuses repeat; companies and amounts do not.
    expect(steps.groupOptions).toEqual(["no grouping", "group by Status"])
    expect(steps.grouped).toEqual(["▸ Awaiting reply (10)", "▸ Rejected (10)", "▸ Interview (10)"])
    expect(steps.expanded).toEqual({ headings: ["▾ Awaiting reply (10)", "▸ Rejected (10)", "▸ Interview (10)"], rows: 10 })
    expect(steps.byDate).toEqual(["11-01", "11-01", "11-02"])
  })
})
