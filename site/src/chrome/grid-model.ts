import {
  columnFacetingFeature,
  columnFilteringFeature,
  columnGroupingFeature,
  constructTable,
  createExpandedRowModel,
  createFacetedRowModel,
  createFacetedUniqueValues,
  createFilteredRowModel,
  createGroupedRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  rowExpandingFeature,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  type ColumnDef,
  type FilterFn,
  type FilterFnOption,
} from "@tanstack/table-core"
import { storeReactivityBindings } from "@tanstack/table-core/store-reactivity-bindings"
import { cellKey, detectKind, isGroupable, type ColumnKind } from "./column-types.ts"
import { compareCells } from "./compare-cells.ts"

const PAGE_SIZE = 25

// One row of the page's table: its own <tr>, the text of each cell, and how many identical rows
// were merged into it.
export type GridRow = { element: HTMLTableRowElement; cells: string[]; copies: number }

export type GridColumn = { id: string; index: number; label: string; kind: ColumnKind; groupable: boolean; values: string[] }

// Filter values per kind: text a string, number and date a [from, to] pair of typed text, category
// the picked values.
export type RangeFilter = [string, string]

const features = tableFeatures({
  coreReactivityFeature: storeReactivityBindings(),
  columnFilteringFeature,
  globalFilteringFeature,
  columnFacetingFeature,
  columnGroupingFeature,
  rowExpandingFeature,
  rowSortingFeature,
  rowPaginationFeature,
  filteredRowModel: createFilteredRowModel(),
  facetedRowModel: createFacetedRowModel(),
  facetedUniqueValues: createFacetedUniqueValues(),
  groupedRowModel: createGroupedRowModel(),
  sortedRowModel: createSortedRowModel(),
  expandedRowModel: createExpandedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  filterFns: { includesString: filterFn_includesString },
})

export type Grid = ReturnType<typeof createGrid>

function inRange(column: GridColumn): FilterFn<typeof features, GridRow> {
  return (row, _id, value: RangeFilter) => {
    const from = cellKey(column.kind, value[0])
    const to = cellKey(column.kind, value[1])
    if (from === undefined && to === undefined) return true
    const key = cellKey(column.kind, row.original.cells[column.index] ?? "")
    return key !== undefined && (from === undefined || key >= from) && (to === undefined || key <= to)
  }
}

const pickedOne: FilterFn<typeof features, GridRow> = (row, id, value: string[]) =>
  value.length === 0 || value.includes(String(row.getValue(id)))

function filterFor(column: GridColumn): FilterFnOption<typeof features, GridRow> {
  if (column.kind === "number" || column.kind === "date") return inRange(column)
  return column.kind === "category" ? pickedOne : "includesString"
}

export function describeColumns(headers: readonly HTMLTableCellElement[], rows: readonly GridRow[]): GridColumn[] {
  return headers.map((header, index) => {
    const values = rows.map((row) => row.cells[index] ?? "")
    return {
      id: String(index),
      index,
      label: header.textContent?.trim() ?? "",
      kind: detectKind(values),
      groupable: isGroupable(values),
      values,
    }
  })
}

function columnDef(column: GridColumn): ColumnDef<typeof features, GridRow> {
  return {
    id: column.id,
    header: column.label,
    accessorFn: (row: GridRow) => (row.cells[column.index] ?? "").trim(),
    filterFn: filterFor(column),
    sortFn: (a, b) => compareCells(column.kind, a.original.cells[column.index] ?? "", b.original.cells[column.index] ?? ""),
    enableGrouping: column.groupable,
  }
}

export function createGrid(columns: readonly GridColumn[], rows: GridRow[]) {
  return constructTable({
    features,
    data: rows,
    columns: columns.map(columnDef),
    globalFilterFn: "includesString",
    groupedColumnMode: false,
    initialState: { pagination: { pageIndex: 0, pageSize: PAGE_SIZE } },
  })
}
