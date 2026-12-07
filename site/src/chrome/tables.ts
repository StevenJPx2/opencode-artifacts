import { facets, filterRow, pager, sortHeaders, toolbar } from "./grid-controls.ts"
import { appendAll, button, el } from "./grid-dom.ts"
import { createGrid, describeColumns, type Grid, type GridRow } from "./grid-model.ts"

// Markdown tables with at least MIN_ROWS body rows become interactive. Each column's kind (number,
// date, category or text, see column-types.ts) picks its filter; category values show with counts;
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

function enhance(scroller: HTMLElement, table: HTMLTableElement): void {
  const headers = [...table.querySelectorAll<HTMLTableCellElement>("thead th")]
  const body = table.tBodies[0]
  if (!body || headers.length === 0 || body.rows.length < MIN_ROWS) return
  const rows = readRows(body)
  const columns = describeColumns(headers, rows)
  const grid = createGrid(columns, rows)

  const wrapper = el("div", "artifact-grid")
  scroller.replaceWith(wrapper)
  const controls = [
    toolbar(grid, columns, rows.length),
    facets(grid, columns),
    filterRow(grid, columns),
    pager(grid),
    sortHeaders(grid, headers),
  ]
  const [bar, strips, filters, pages] = controls
  if (!bar || !strips || !filters || !pages) return
  appendAll(wrapper, bar.element, strips.element, scroller, pages.element)
  table.tHead?.appendChild(filters.element)
  const heading = groupRows(grid, headers.length)

  const render = (): void => {
    body.replaceChildren(...grid.getRowModel().rows.map((row) => (row.getIsGrouped() ? heading(row) : row.original.element)))
    for (const control of controls) control.update()
  }
  grid.store.subscribe(render)
  render()
}

for (const scroller of document.querySelectorAll<HTMLElement>(".artifact-table")) {
  const table = scroller.querySelector(":scope > table")
  if (table instanceof HTMLTableElement) enhance(scroller, table)
}
