// What kind of data a table column holds, guessed from its cells, and the values each kind sorts
// and filters by. Pure functions: the page script and the tests share them.

export type ColumnKind = "number" | "date" | "category" | "text"

// A kind wins when this share of a column's non-empty cells read as it.
const KIND_SHARE = 0.8
// A category (filtered with a dropdown) has 2 to this many distinct values, each used about twice
// or more on average.
const MAX_CATEGORY_VALUES = 60

const NUMBER = /^[-+]?[$€£¥₹]?\s*[-+]?\d[\d,]*(?:\.\d+)?\s*%?$/

export function parseNumber(text: string): number | undefined {
  const trimmed = text.trim()
  if (!NUMBER.test(trimmed)) return undefined
  const value = Number(trimmed.replace(/[^\d.+-]/g, ""))
  return Number.isFinite(value) ? value : undefined
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
// Dates without a year sort and filter within one placeholder year, so a column of "11-03"
// style dates orders correctly. A column mixing both forms is rare.
const NO_YEAR = 2000

type ReadDate = { key: number; hasYear: boolean }

function dateOf(year: number | undefined, month: number, day: number): ReadDate | undefined {
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined
  return { key: Date.UTC(year ?? NO_YEAR, month - 1, day), hasYear: year !== undefined }
}

const year = (text: string | undefined) => (text === undefined ? undefined : Number(text))

function monthNumber(name: string): number {
  return MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1
}

// 2026-12-07, 2026/12/07 (with an optional time), 12-07 or 12/07 (month first), Dec 7, Dec 7 2026,
// 7 Dec, 7 December 2026. Anything else (such as "12-0x") is undefined.
function readDate(text: string): ReadDate | undefined {
  const value = text.trim()
  let match = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s]\d{1,2}:\d{2}(?::\d{2})?\S*)?$/.exec(value)
  if (match) return dateOf(year(match[1]), Number(match[2]), Number(match[3]))
  match = /^(\d{1,2})[-/](\d{1,2})$/.exec(value)
  if (match) return dateOf(undefined, Number(match[1]), Number(match[2]))
  match = /^([a-z]{3,9})\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?$/i.exec(value)
  if (match && monthNumber(match[1] ?? "") > 0) return dateOf(year(match[3]), monthNumber(match[1] ?? ""), Number(match[2]))
  match = /^(\d{1,2})\s+([a-z]{3,9})\.?(?:,?\s+(\d{4}))?$/i.exec(value)
  if (match && monthNumber(match[2] ?? "") > 0) return dateOf(year(match[3]), monthNumber(match[2] ?? ""), Number(match[1]))
  return undefined
}

// Epoch ms; a date without a year falls in a placeholder year.
export function parseDate(text: string): number | undefined {
  return readDate(text)?.key
}

// A date picker's value (2026-11-03) as the key it filters by. In a column whose dates have no
// year, only the month and day count.
export function pickedDateKey(picked: string, yearless: boolean): number | undefined {
  const read = readDate(picked)
  if (!read || !yearless) return read?.key
  const date = new Date(read.key)
  return Date.UTC(NO_YEAR, date.getUTCMonth(), date.getUTCDate())
}

// Whether most of a date column's cells leave out the year.
export function isYearless(cells: readonly string[]): boolean {
  const dates = cells.map(readDate).filter((date) => date !== undefined)
  return dates.filter((date) => !date.hasYear).length * 2 > dates.length
}

function share(values: readonly string[], parse: (text: string) => number | undefined): number {
  return values.filter((value) => parse(value) !== undefined).length / values.length
}

function distinctCount(values: readonly string[]): number {
  return new Set(values.map((value) => value.trim())).size
}

export function detectKind(cells: readonly string[]): ColumnKind {
  const values = cells.filter((cell) => cell.trim() !== "")
  if (values.length === 0) return "text"
  if (share(values, parseNumber) >= KIND_SHARE) return "number"
  if (share(values, parseDate) >= KIND_SHARE) return "date"
  const distinct = distinctCount(values)
  if (distinct >= 2 && distinct <= MAX_CATEGORY_VALUES && distinct * 2 <= values.length) return "category"
  return "text"
}

// Grouping is offered for columns whose values repeat: on average twice or more each.
export function isGroupable(cells: readonly string[]): boolean {
  const distinct = distinctCount(cells)
  return distinct > 1 && distinct * 2 <= cells.length
}

// The number a cell sorts and range-filters by in a number or date column.
export function cellKey(kind: ColumnKind, text: string): number | undefined {
  if (kind === "number") return parseNumber(text)
  if (kind === "date") return parseDate(text)
  return undefined
}
