import { describe, expect, test } from "vite-plus/test"
import { renderStandalone } from "../../test/worker.ts"
import { findChrome, framesPage, runInChrome } from "../render/layout-harness.ts"

const chrome = findChrome()

// Thirty applications like a job-search log: month-day dates, unique companies, a status category,
// twelve sources (more than a dropdown holds, so a combobox) and amounts. The first row appears
// twice, so the table shows it once with ×2.
const STATUSES = ["Awaiting reply", "Rejected", "Interview"]
const rows = Array.from({ length: 30 }, (_, i) => ({
  date: "11-" + String((i % 28) + 1).padStart(2, "0"),
  company: "Company " + (i + 1),
  status: STATUSES[i % 3] ?? "",
  via: "source " + (i % 12),
  amount: ((i * 7919) % 2000).toLocaleString("en-US"),
}))
const line = (row: (typeof rows)[number]) => "| " + [row.date, row.company, row.status, row.via, row.amount].join(" | ") + " |"
const markdown =
  "| Date | Company | Status | Via | Amount |\n|---|---|---|---|---|\n" +
  [line(rows[0]!), ...rows.map(line)].join("\n") +
  "\n\n| a | b |\n|---|---|\n| 1 | 2 |\n| 3 | 4 |"

// Runs in the harness page: drives the frame's controls through their value and open properties,
// as a reader's clicks would, and records what shows.
const DRIVE = String.raw`
addEventListener("load", async () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 50))
  let steps
  try {
    await settle()
    const doc = document.querySelector("iframe").contentDocument
    const grid = doc.querySelector(".artifact-grid")
    const $ = (selector) => grid.querySelector(selector)
    const $$ = (selector) => [...grid.querySelectorAll(selector)]
    const type = (input, value) => { input.value = value; input.dispatchEvent(new doc.defaultView.Event("input")) }
    const column = (index) => $$("tbody tr:not(.artifact-grid-group)").map((row) => row.cells[index].textContent.trim())
    const count = () => $(".artifact-grid-count").textContent
    const filters = $$(".artifact-grid-filters > td")
    // Picking as a reader does: open the list and click the item, so the control reports it.
    const choose = async (control, values) => {
      control.open = true; await settle()
      for (const value of values) { control.querySelector('[value="' + value + '"]').click(); await settle() }
      control.open = false; await settle()
    }
    const enterDate = async (input, text) => {
      input.focus(); type(input, text)
      input.dispatchEvent(new doc.defaultView.KeyboardEvent("keydown", { key: "Enter", bubbles: true })); input.blur(); await settle()
    }
    const status = filters[2].querySelector("ui-select, ui-combobox")
    const via = filters[3].querySelector("ui-select, ui-combobox")
    const dates = filters[0].querySelectorAll("ui-date-picker")
    const [from, to] = dates[0].querySelectorAll("input")
    const options = (control) => [...control.querySelectorAll(".artifact-choice-item")].map((item) => item.querySelector(".artifact-choice-text").textContent + " " + item.querySelector(".artifact-choice-count").textContent)
    steps = { grids: doc.querySelectorAll(".artifact-grid").length, plainTables: doc.querySelectorAll(".artifact-table > table").length }
    steps.controls = { status: status.localName, via: via.localName, dates: [...dates].map((picker) => picker.localName), nativeSelects: grid.querySelectorAll("select").length }
    steps.initial = { count: count(), copies: $(".artifact-grid-copies").textContent, status: options(status), rows: column(0).length, page: $(".artifact-grid-page-number").textContent }

    // Picking narrows the rows; the field being used must not move or resize meanwhile.
    const box = () => { const r = via.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width)].join() }
    const before = box()
    via.querySelector("input").dispatchEvent(new doc.defaultView.PointerEvent("pointerdown", { bubbles: true }))
    via.open = true; await settle()
    via.querySelector('[value="source 3"]').click(); await settle()
    steps.viaHeld = { same: box() === before, count: count() }
    via.open = false; await settle()
    via.querySelector(".artifact-combobox-chip-remove").click(); await settle()
    await choose(status, ["Rejected", "Interview"])
    steps.picked = { count: count(), status: options(status), statuses: [...new Set(column(2))].sort(), viaShown: [...via.querySelectorAll(".artifact-choice-item:not([data-empty])")].length }
    await choose(status, ["Rejected", "Interview"])

    await enterDate(from, "2026-11-10"); await enterDate(to, "2026-11-12")
    steps.dates = { count: count(), dates: [...new Set(column(0))].sort() }
    await enterDate(from, ""); await enterDate(to, "")

    via.open = true; await settle()
    const menu = doc.querySelector(".artifact-choice-menu[data-open]")
    steps.viaMenu = { items: menu.querySelectorAll(".artifact-choice-item").length, height: menu.getBoundingClientRect().height, scrolls: menu.scrollHeight > menu.clientHeight }
    via.open = false; await settle()

    // The amount slider's minimum thumb, moved as a reader's drag or arrow keys would.
    const slider = filters[4].querySelector("ui-slider")
    const [minimum] = slider.querySelectorAll("input[type=range]")
    const slide = (input, value) => { input.value = value; input.dispatchEvent(new doc.defaultView.Event("input", { bubbles: true })); input.dispatchEvent(new doc.defaultView.Event("change", { bubbles: true })) }
    steps.slider = { thumbs: slider.querySelectorAll("ui-slider-thumb").length, shown: slider.querySelector(".artifact-slider-value").textContent }
    slide(minimum, "1500"); await settle()
    steps.minimum = { count: count(), smallest: Math.min(...column(4).map((value) => Number(value.replaceAll(",", "")))) }
    slide(minimum, minimum.min); await settle()

    const groupBy = $(".artifact-grid-bar ui-select")
    steps.groupOptions = [...groupBy.querySelectorAll(".artifact-choice-text")].map((item) => item.textContent)
    await choose(groupBy, ["2"])
    steps.grouped = $$(".artifact-grid-group-toggle").map((toggle) => toggle.textContent)
    $$(".artifact-grid-group-toggle")[0].click(); await settle()
    steps.expanded = { headings: $$(".artifact-grid-group-toggle").map((toggle) => toggle.textContent), rows: column(2).length }
    await choose(groupBy, [""])

    $$(".artifact-grid-sort")[0].click(); await settle()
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
    // Three statuses fit a dropdown; twelve sources get a combobox; dates get one from–to picker.
    expect(steps.controls).toEqual({
      status: "ui-select",
      via: "ui-combobox",
      dates: ["ui-date-picker"],
      nativeSelects: 0,
    })
    expect(steps.initial).toEqual({
      count: "30 rows",
      copies: "×2",
      status: ["Awaiting reply 10", "Rejected 10", "Interview 10"],
      rows: 25,
      page: "page 1/2",
    })
    // Picking keeps every value's count: counts reflect the other filters, not this one.
    expect(steps.picked).toEqual({
      count: "20 of 30 rows",
      status: ["Awaiting reply 10", "Rejected 10", "Interview 10"],
      statuses: ["Interview", "Rejected"],
      // Sources whose rows the picked statuses hide drop out of the Via list.
      viaShown: 8,
    })
    // Picked dates carry a year; this table's dates do not, so only month and day count.
    expect(steps.dates).toEqual({ count: "3 of 30 rows", dates: ["11-10", "11-11", "11-12"] })
    expect(steps.viaHeld).toEqual({ same: true, count: "3 of 30 rows" })
    expect(steps.viaMenu.items).toBe(12)
    expect(steps.viaMenu.height).toBeLessThanOrEqual(320)
    expect(steps.slider).toEqual({ thumbs: 2, shown: "0 – 1,975" })
    expect(steps.minimum.count).toBe(rows.filter((row) => Number(row.amount.replaceAll(",", "")) >= 1500).length + " of 30 rows")
    expect(steps.minimum.smallest).toBeGreaterThanOrEqual(1500)
    expect(steps.groupOptions).toEqual(["no grouping", "group by Status", "group by Via"])
    expect(steps.grouped).toEqual(["▸ Awaiting reply (10)", "▸ Rejected (10)", "▸ Interview (10)"])
    expect(steps.expanded).toEqual({ headings: ["▾ Awaiting reply (10)", "▸ Rejected (10)", "▸ Interview (10)"], rows: 10 })
    expect(steps.byDate).toEqual(["11-01", "11-01", "11-02"])
  })
})
