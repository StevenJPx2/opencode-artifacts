import { createChoice } from "./controls/choice.ts"
import { createDateRange } from "./controls/date-field.ts"
import { createRangeSlider } from "./controls/slider.ts"
import { parseNumber } from "./column-types.ts"
import { appendAll, button, el, searchInput } from "./controls/dom.ts"
import type { Grid, GridColumn, RangeFilter } from "./grid-model.ts"

// Each control is built once and keeps itself in sync through its update, called on every change.
export type Control = { element: HTMLElement; update: () => void }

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
    const picker = createChoice({
      label: "Group rows by",
      placeholder: "no grouping",
      options: [
        { value: "", label: "no grouping" },
        ...groupable.map((column) => ({ value: column.id, label: "group by " + column.label })),
      ],
      onChange: ([id]) => {
        grid.setExpanded({})
        grid.setGrouping(id ? [id] : [])
      },
    })
    bar.appendChild(picker.element)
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

// The column's values, most common first, each with how many rows have it under the other filters
// (a column's own picks never hide its alternatives). Several can be picked.
function categoryCell(grid: Grid, column: GridColumn): Control {
  const cell = el("td", "")
  const choice = createChoice({
    label: "Filter " + column.label,
    placeholder: "any",
    multiple: true,
    options: byFrequency(column.values).map((value) => ({ value, label: value })),
    onChange: (picked) => grid.getColumn(column.id)?.setFilterValue(picked.length > 0 ? picked : undefined),
  })
  cell.appendChild(choice.element)
  const update = () => choice.setCounts((grid.getColumn(column.id)?.getFacetedUniqueValues() ?? new Map()) as Map<string, number>)
  return { element: cell, update }
}

// The finest step the column's numbers need: 1 for whole numbers, 0.1 for one decimal place…
function stepFor(values: readonly string[]): number {
  const places = Math.max(0, ...values.map((value) => /\.(\d+)/.exec(value)?.[1]?.length ?? 0))
  return 10 ** -Math.min(places, 6)
}

// A two-thumb slider across the column's smallest to largest number; undefined when every row has
// the same number, leaving nothing to narrow. At both ends it filters nothing.
function numberSlider(grid: Grid, column: GridColumn): HTMLElement | undefined {
  const numbers = column.values.map(parseNumber).filter((value) => value !== undefined)
  const min = Math.min(...numbers)
  const max = Math.max(...numbers)
  if (!(min < max)) return undefined
  return createRangeSlider({
    label: column.label,
    min,
    max,
    step: stepFor(column.values),
    onChange: ([low, high]) =>
      grid
        .getColumn(column.id)
        ?.setFilterValue(low <= min && high >= max ? undefined : ([String(low), String(high)] satisfies RangeFilter)),
  })
}

function rangeCell(grid: Grid, column: GridColumn): Control {
  const cell = el("td", "")
  const fields = el("div", "artifact-grid-range")
  cell.appendChild(fields)
  const date = column.kind === "date"
  const [low, high] = date ? ["from", "to"] : ["min", "max"]
  const range: RangeFilter = ["", ""]
  const set = (side: 0 | 1, value: string) => {
    range[side] = value.trim()
    grid.getColumn(column.id)?.setFilterValue(range[0] || range[1] ? [...range] : undefined)
  }
  if (date) {
    fields.appendChild(
      createDateRange({
        label: column.label,
        onChange: (picked) => grid.getColumn(column.id)?.setFilterValue(picked[0] || picked[1] ? picked : undefined),
      }),
    )
  } else {
    const slider = numberSlider(grid, column)
    if (slider) fields.appendChild(slider)
    else
      appendAll(
        fields,
        searchInput(column.label + " " + low, low, (value) => set(0, value)),
        searchInput(column.label + " " + high, high, (value) => set(1, value)),
      )
  }
  return { element: cell, update: () => {} }
}

// The row under the headers: a text box, a value picker, a min/max pair or a from/to date pair.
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
