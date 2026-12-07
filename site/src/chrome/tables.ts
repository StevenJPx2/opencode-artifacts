import { filterRow, pager, sortHeaders, toolbar } from "./grid-controls.ts"
import { appendAll, button, el } from "./controls/dom.ts"
import { createGrid, describeColumns, type Grid, type GridRow } from "./grid-model.ts"

// Markdown tables with at least MIN_ROWS body rows become interactive. Each column's kind (number,
// date, category or text, see column-types.ts) picks its filter: text box, value dropdown with
// counts, min/max, or from/to date pickers;
// rows can be grouped by any column whose values repeat; identical rows merge into one with ×N.
// The page's own <tr> elements are reused, so cell content is never re-rendered or re-parsed.
const MIN_ROWS = 6

function readRows(body: HTMLTableSectionElement): GridRow[] {
  const merged = new Map<string, GridRow>()
  for (const element of body.rows) {
    const cells = [...element.cells].map((cell) => cell.textContent ?? "")
    const key = cells.join("\u001f")
    const existing = merged.get(key)
    if (existing) existing.copies++
    else merged.set(key, { element, cells, copies: 1 })
  }
  const rows = [...merged.values()]
  for (const row of rows.filter((row) => row.copies > 1)) {
    const badge = el("span", "artifact-grid-copies", "×" + row.copies)
    badge.title = row.copies + " identical rows"
    row.element.lastElementChild?.appendChild(badge)
  }
  return rows
}

// A grouped view shows one heading row per value; its rows follow when it is expanded.
function groupRows(grid: Grid, columnCount: number): (row: ReturnType<Grid["getRowModel"]>["rows"][number]) => HTMLTableRowElement {
  const cache = new Map<string, { row: HTMLTableRowElement; toggle: HTMLButtonElement }>()
  return (row) => {
    let entry = cache.get(row.id)
    if (!entry) {
      const element = el("tr", "artifact-grid-group")
      const cell = el("td", "")
      cell.colSpan = columnCount
      const toggle = button("artifact-grid-group-toggle", "", () => grid.getRow(row.id)?.toggleExpanded())
      cell.appendChild(toggle)
      element.appendChild(cell)
      entry = { row: element, toggle }
      cache.set(row.id, entry)
    }
    const value = String(row.groupingColumnId ? row.getGroupingValue(row.groupingColumnId) : "") || "(empty)"
    entry.toggle.textContent = (row.getIsExpanded() ? "▾ " : "▸ ") + value + " (" + row.getLeafRows().length + ")"
    entry.toggle.setAttribute("aria-expanded", String(row.getIsExpanded()))
    return entry.row
  }
}

// While the reader works the filters, the table keeps its column widths and height, so the field
// in use and its open list stay put as rows come and go. Both are let go once focus leaves the table.
function holdSize(wrapper: HTMLElement, table: HTMLTableElement, headers: readonly HTMLTableCellElement[]): void {
  let held = false
  const hold = () => {
    if (held) return
    held = true
    const widths = headers.map((header) => header.getBoundingClientRect().width)
    headers.forEach((header, index) => (header.style.width = widths[index] + "px"))
    table.style.width = table.getBoundingClientRect().width + "px"
    table.style.tableLayout = "fixed"
    wrapper.style.minHeight = wrapper.getBoundingClientRect().height + "px"
  }
  const release = () => {
    if (!held || wrapper.contains(document.activeElement) || wrapper.querySelector("[data-open]")) return
    held = false
    for (const header of headers) header.style.width = ""
    table.style.width = ""
    table.style.tableLayout = ""
    wrapper.style.minHeight = ""
  }
  const filters = table.tHead?.querySelector(".artifact-grid-filters")
  for (const type of ["pointerdown", "focusin"]) filters?.addEventListener(type, hold, true)
  wrapper.addEventListener(
    "openchange",
    (event) => ((event as CustomEvent<{ value: boolean }>).detail.value ? hold() : setTimeout(release)),
    true,
  )
  wrapper.addEventListener("focusout", () => setTimeout(release))
}

function enhance(scroller: HTMLElement, table: HTMLTableElement): void {
  const headers = [...table.querySelectorAll<HTMLTableCellElement>("thead th")]
  const body = table.tBodies[0]
  if (!body || headers.length === 0 || body.rows.length < MIN_ROWS) return
  const rows = readRows(body)
  const columns = describeColumns(headers, rows)
  const grid = createGrid(columns, rows)

  const wrapper = el("div", "artifact-grid")
  scroller.replaceWith(wrapper)
  const controls = [toolbar(grid, columns, rows.length), filterRow(grid, columns), pager(grid), sortHeaders(grid, headers)]
  const [bar, filters, pages] = controls
  if (!bar || !filters || !pages) return
  appendAll(wrapper, bar.element, scroller, pages.element)
  table.tHead?.appendChild(filters.element)
  const heading = groupRows(grid, headers.length)

  const render = (): void => {
    body.replaceChildren(...grid.getRowModel().rows.map((row) => (row.getIsGrouped() ? heading(row) : row.original.element)))
    for (const control of controls) control.update()
  }
  grid.store.subscribe(render)
  render()
  holdSize(wrapper, table, headers)
}

for (const scroller of document.querySelectorAll<HTMLElement>(".artifact-table")) {
  const table = scroller.querySelector(":scope > table")
  if (table instanceof HTMLTableElement) enhance(scroller, table)
}
