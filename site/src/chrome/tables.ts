import {
  columnFilteringFeature,
  constructTable,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  type ColumnDef,
} from "@tanstack/table-core"
import { storeReactivityBindings } from "@tanstack/table-core/store-reactivity-bindings"
import { compareCells } from "./compare-cells.ts"

// Markdown tables with at least MIN_ROWS body rows get a filter box, per-column filters, sortable
// headers and pages of PAGE_SIZE rows. The page's own <tr> elements are reused: TanStack decides
// which rows show and in what order, so cell content is never re-rendered or re-parsed.
const MIN_ROWS = 6
const PAGE_SIZE = 25

type Row = { element: HTMLTableRowElement; cells: string[] }

const features = tableFeatures({
  coreReactivityFeature: storeReactivityBindings(),
  columnFilteringFeature,
  globalFilteringFeature,
  rowSortingFeature,
  rowPaginationFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  filterFns: { includesString: filterFn_includesString },
})

// appendChild rather than append: Bun's HTMLRewriter types also declare a global Element.append.
function appendAll(parent: Node, ...children: Node[]): void {
  for (const child of children) parent.appendChild(child)
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.className = className
  node.textContent = text
  return node
}

function filterInput(label: string, placeholder: string, onInput: (value: string) => void): HTMLInputElement {
  const input = element("input", "artifact-grid-filter")
  input.type = "search"
  input.placeholder = placeholder
  input.setAttribute("aria-label", label)
  input.addEventListener("input", () => onInput(input.value))
  return input
}

function enhance(scroller: HTMLElement, table: HTMLTableElement): void {
  const headers = [...table.querySelectorAll<HTMLTableCellElement>("thead th")]
  const body = table.tBodies[0]
  if (!body || headers.length === 0) return
  const data: Row[] = [...body.rows].map((row) => ({ element: row, cells: [...row.cells].map((cell) => cell.textContent ?? "") }))
  if (data.length < MIN_ROWS) return

  const columns: ColumnDef<typeof features, Row>[] = headers.map((header, index) => ({
    id: String(index),
    header: header.textContent ?? "",
    accessorFn: (row) => row.cells[index] ?? "",
    filterFn: "includesString",
    sortFn: (a, b) => compareCells(a.original.cells[index] ?? "", b.original.cells[index] ?? ""),
    sortUndefined: "last",
  }))
  const grid = constructTable({
    features,
    columns,
    data,
    globalFilterFn: "includesString",
    initialState: { pagination: { pageIndex: 0, pageSize: PAGE_SIZE } },
  })

  const wrapper = element("div", "artifact-grid")
  scroller.replaceWith(wrapper)
  const toolbar = element("div", "artifact-grid-bar")
  const count = element("span", "artifact-grid-count")
  count.setAttribute("aria-live", "polite")
  appendAll(
    toolbar,
    filterInput("Filter all columns", "filter rows…", (value) => grid.setGlobalFilter(value)),
    count,
  )
  const pager = element("div", "artifact-grid-pager")
  const previous = element("button", "artifact-grid-page", "‹ prev")
  const page = element("span", "artifact-grid-page-number")
  const next = element("button", "artifact-grid-page", "next ›")
  previous.type = next.type = "button"
  previous.addEventListener("click", () => grid.previousPage())
  next.addEventListener("click", () => grid.nextPage())
  appendAll(pager, previous, page, next)
  appendAll(wrapper, toolbar, scroller, pager)

  const sortButtons = headers.map((header, index) => {
    const button = element("button", "artifact-grid-sort")
    button.type = "button"
    appendAll(button, ...header.childNodes, element("span", "artifact-grid-sort-mark"))
    button.addEventListener("click", () => grid.getColumn(String(index))?.toggleSorting())
    header.appendChild(button)
    return button
  })
  const filterRow = element("tr", "artifact-grid-filters")
  headers.forEach((header, index) => {
    const cell = element("td", "")
    cell.appendChild(
      filterInput("Filter " + (header.textContent ?? "column " + (index + 1)), "filter", (value) =>
        grid.getColumn(String(index))?.setFilterValue(value),
      ),
    )
    filterRow.appendChild(cell)
  })
  table.tHead?.appendChild(filterRow)

  const render = (): void => {
    body.replaceChildren(...grid.getRowModel().rows.map((row) => row.original.element))
    headers.forEach((header, index) => {
      const sorted = grid.getColumn(String(index))?.getIsSorted()
      header.setAttribute("aria-sort", sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none")
      const mark = sortButtons[index]?.lastElementChild
      if (mark) mark.textContent = sorted === "asc" ? "▲" : sorted === "desc" ? "▼" : "↕"
    })
    const shown = grid.getFilteredRowModel().rows.length
    count.textContent = shown === data.length ? data.length + " rows" : shown + " of " + data.length + " rows"
    const pages = grid.getPageCount()
    pager.hidden = pages <= 1
    page.textContent = "page " + (grid.store.state.pagination.pageIndex + 1) + "/" + Math.max(pages, 1)
    previous.disabled = !grid.getCanPreviousPage()
    next.disabled = !grid.getCanNextPage()
  }
  grid.store.subscribe(render)
  render()
}

for (const scroller of document.querySelectorAll<HTMLElement>(".artifact-table")) {
  const table = scroller.querySelector(":scope > table")
  if (table instanceof HTMLTableElement) enhance(scroller, table)
}
