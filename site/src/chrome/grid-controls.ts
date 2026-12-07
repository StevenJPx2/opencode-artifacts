import { appendAll, button, el, searchInput } from "./grid-dom.ts"
import type { Grid, GridColumn, RangeFilter } from "./grid-model.ts"

// Each control is built once and keeps itself in sync through its update, called on every change.
export type Control = { element: HTMLElement; update: () => void }

const MAX_FACET_COLUMNS = 4

function noControl(): Control {
  return { element: el("span", ""), update: () => {} }
}

// Filter box, row count and the group-by picker.
export function toolbar(grid: Grid, columns: readonly GridColumn[], total: number): Control {
  const bar = el("div", "artifact-grid-bar")
  const count = el("span", "artifact-grid-count")
  count.setAttribute("aria-live", "polite")
  appendAll(
    bar,
    searchInput("Filter all columns", "filter rows…", (value) => grid.setGlobalFilter(value)),
    count,
  )
  const groupable = columns.filter((column) => column.groupable)
  if (groupable.length > 0) {
    const picker = el("select", "artifact-grid-group-by")
    picker.setAttribute("aria-label", "Group rows by")
    appendAll(picker, new Option("no grouping", ""), ...groupable.map((column) => new Option("group by " + column.label, column.id)))
    picker.addEventListener("change", () => {
      grid.setExpanded({})
      grid.setGrouping(picker.value ? [picker.value] : [])
    })
    bar.appendChild(picker)
  }
  const update = () => {
    const shown = grid.getFilteredRowModel().rows.length
    count.textContent = shown === total ? total + " rows" : shown + " of " + total + " rows"
  }
  return { element: bar, update }
}

// Most common first; ties keep the order they first appear in.
function byFrequency(cells: readonly string[]): string[] {
  const counts = new Map<string, number>()
  for (const cell of cells) if (cell.trim()) counts.set(cell.trim(), (counts.get(cell.trim()) ?? 0) + 1)
  return [...counts.keys()].sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0))
}

// One strip per category column: every value with how many rows have it under the other filters.
// Clicking values picks them; the column then shows only rows with a picked value.
export function facets(grid: Grid, columns: readonly GridColumn[]): Control {
  const categories = columns.filter((column) => column.kind === "category").slice(0, MAX_FACET_COLUMNS)
  if (categories.length === 0) return noControl()
  const container = el("div", "artifact-grid-facets")
  const updates = categories.map((column) => {
    const strip = el("div", "artifact-grid-facet")
    strip.setAttribute("role", "group")
    strip.setAttribute("aria-label", column.label)
    const values = byFrequency(column.values)
    const picked = () => (grid.getColumn(column.id)?.getFilterValue() as string[] | undefined) ?? []
    const toggle = (value: string) => {
      const next = picked().includes(value) ? picked().filter((item) => item !== value) : [...picked(), value]
      grid.getColumn(column.id)?.setFilterValue(next.length > 0 ? next : undefined)
    }
    const chips = values.map((value) => button("artifact-grid-chip", "", () => toggle(value)))
    appendAll(strip, el("span", "artifact-grid-facet-label", column.label), ...chips)
    container.appendChild(strip)
    return () => {
      const counts = grid.getColumn(column.id)?.getFacetedUniqueValues() ?? new Map<unknown, number>()
      chips.forEach((chip, index) => {
        const value = values[index] ?? ""
        chip.textContent = value + " " + (counts.get(value) ?? 0)
        chip.setAttribute("aria-pressed", String(picked().includes(value)))
      })
    }
  })
  return { element: container, update: () => updates.forEach((update) => update()) }
}

function rangeCell(grid: Grid, column: GridColumn): Control {
  const cell = el("td", "artifact-grid-range")
  const [low, high] = column.kind === "date" ? ["from", "to"] : ["min", "max"]
  const range: RangeFilter = ["", ""]
  const set = (side: 0 | 1, value: string) => {
    range[side] = value.trim()
    grid.getColumn(column.id)?.setFilterValue(range[0] || range[1] ? [...range] : undefined)
  }
  appendAll(
    cell,
    searchInput(column.label + " " + low, low, (value) => set(0, value)),
    searchInput(column.label + " " + high, high, (value) => set(1, value)),
  )
  return { element: cell, update: () => {} }
}

function categoryCell(grid: Grid, column: GridColumn): Control {
  const cell = el("td", "artifact-grid-picked")
  const update = () => {
    const picked = (grid.getColumn(column.id)?.getFilterValue() as string[] | undefined) ?? []
    cell.textContent = picked.length === 0 ? "any" : picked.length === 1 ? (picked[0] ?? "") : picked.length + " picked"
  }
  return { element: cell, update }
}

// The row under the headers: a text box, a from/to or min/max pair, or the picked categories.
export function filterRow(grid: Grid, columns: readonly GridColumn[]): Control {
  const row = el("tr", "artifact-grid-filters")
  const cells = columns.map((column) => {
    if (column.kind === "number" || column.kind === "date") return rangeCell(grid, column)
    if (column.kind === "category") return categoryCell(grid, column)
    const cell = el("td", "")
    cell.appendChild(
      searchInput("Filter " + column.label, "filter", (value) => grid.getColumn(column.id)?.setFilterValue(value || undefined)),
    )
    return { element: cell, update: () => {} }
  })
  appendAll(row, ...cells.map((cell) => cell.element))
  return { element: row, update: () => cells.forEach((cell) => cell.update()) }
}

export function pager(grid: Grid): Control {
  const container = el("div", "artifact-grid-pager")
  const page = el("span", "artifact-grid-page-number")
  const previous = button("artifact-grid-page", "‹ prev", () => grid.previousPage())
  const next = button("artifact-grid-page", "next ›", () => grid.nextPage())
  appendAll(container, previous, page, next)
  const update = () => {
    const pages = grid.getPageCount()
    container.hidden = pages <= 1
    page.textContent = "page " + (grid.store.state.pagination.pageIndex + 1) + "/" + Math.max(pages, 1)
    previous.disabled = !grid.getCanPreviousPage()
    next.disabled = !grid.getCanNextPage()
  }
  return { element: container, update }
}

// Header cells become sort buttons showing ↕, ▲ or ▼.
export function sortHeaders(grid: Grid, headers: readonly HTMLTableCellElement[]): Control {
  const marks = headers.map((header, index) => {
    const mark = el("span", "artifact-grid-sort-mark")
    const sort = button("artifact-grid-sort", "", () => grid.getColumn(String(index))?.toggleSorting())
    appendAll(sort, ...header.childNodes, mark)
    header.appendChild(sort)
    return mark
  })
  const update = () =>
    headers.forEach((header, index) => {
      const sorted = grid.getColumn(String(index))?.getIsSorted()
      header.setAttribute("aria-sort", sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none")
      const mark = marks[index]
      if (mark) mark.textContent = sorted === "asc" ? "▲" : sorted === "desc" ? "▼" : "↕"
    })
  return { element: el("span", ""), update }
}
