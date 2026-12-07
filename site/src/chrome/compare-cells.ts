import { cellKey, type ColumnKind } from "./column-types.ts"

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" })

// Ascending order of two cells in a column of the given kind. Numbers and dates compare by value;
// text in natural order ("item 2" before "item 10"). Empty and unreadable cells sort last.
export function compareCells(kind: ColumnKind, a: string, b: string): number {
  const left = cellKey(kind, a)
  const right = cellKey(kind, b)
  if (left !== undefined && right !== undefined) return left - right
  if (left !== undefined || right !== undefined) return left === undefined ? 1 : -1
  if (!a.trim() || !b.trim()) return Number(!a.trim()) - Number(!b.trim())
  return collator.compare(a, b)
}
