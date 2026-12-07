import { describe, expect, test } from "vite-plus/test"
import { compareCells } from "./compare-cells.ts"
import { detectKind, isGroupable, isYearless, parseDate, parseNumber, pickedDateKey } from "./column-types.ts"

const repeat = (values: string[], times: number) => Array.from({ length: times }, () => values).flat()

describe("table column types", () => {
  test("numbers allow separators, currency and percent signs", () => {
    expect(["1,200", "$3,877", "-3", "12%", "₹40", "1.5"].map(parseNumber)).toEqual([1200, 3877, -3, 12, 40, 1.5])
    expect(["12-03", "v2", "1.2.3", ""].map(parseNumber)).toEqual([undefined, undefined, undefined, undefined])
  })

  test("dates read in the common written forms; month-day without a year orders within a year", () => {
    const day = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d)
    expect(parseDate("2026-12-07")).toBe(day(2026, 12, 7))
    expect(parseDate("2026/12/07 14:02")).toBe(day(2026, 12, 7))
    expect(parseDate("Dec 7, 2026")).toBe(day(2026, 12, 7))
    expect(parseDate("7 December 2026")).toBe(day(2026, 12, 7))
    expect(parseDate("11-03")! < parseDate("12-03")!).toBe(true)
    expect(parseDate("Nov 30")! < parseDate("Dec 1")!).toBe(true)
    expect(["12-0x", "13-01", "Foo 3", "hello"].map(parseDate)).toEqual([undefined, undefined, undefined, undefined])
  })

  test("a column's kind follows most of its cells", () => {
    expect(detectKind(["12", "7", "1,024", "n/a", "3", "9"])).toBe("number")
    expect(detectKind(["11-03", "11-30", "12-0x", "12-03", "11-16", "11-06"])).toBe("date")
    expect(detectKind(repeat(["Awaiting reply", "Rejected", "Paused"], 4))).toBe("category")
    // Like a "Via" column: 50 sources over 140 rows still repeat enough for a dropdown.
    expect(detectKind(Array.from({ length: 140 }, (_, i) => "source " + (i % 50)))).toBe("category")
    expect(detectKind(Array.from({ length: 140 }, (_, i) => "source " + (i % 70)))).toBe("text")
    expect(detectKind(Array.from({ length: 20 }, (_, i) => "Company " + i))).toBe("text")
    expect(detectKind(["", " "])).toBe("text")
    expect(detectKind(repeat(["the same note"], 8))).toBe("text")
  })

  test("a picked date filters a column without years by month and day", () => {
    expect(isYearless(["11-03", "12-07", "2026-01-02"])).toBe(true)
    expect(isYearless(["2026-11-03", "Dec 7, 2026", "12-07"])).toBe(false)
    expect(pickedDateKey("2026-11-03", true)).toBe(parseDate("11-03"))
    expect(pickedDateKey("2026-11-03", false)).toBe(Date.UTC(2026, 10, 3))
    expect(pickedDateKey("", true)).toBeUndefined()
  })

  test("grouping is offered when values repeat", () => {
    expect(isGroupable(repeat(["a", "b", "c"], 3))).toBe(true)
    expect(isGroupable(["a", "b", "c", "d"])).toBe(false)
    expect(isGroupable(repeat(["same"], 6))).toBe(false)
  })

  test("cells sort by value for their kind; unreadable and empty ones last", () => {
    expect(["1,200", "950", "x", "-3"].sort((a, b) => compareCells("number", a, b))).toEqual(["-3", "950", "1,200", "x"])
    expect(["12-03", "12-0x", "11-30", "11-03"].sort((a, b) => compareCells("date", a, b))).toEqual(["11-03", "11-30", "12-03", "12-0x"])
    expect(["item 10", "item 2", "", "Item 1"].sort((a, b) => compareCells("text", a, b))).toEqual(["Item 1", "item 2", "item 10", ""])
  })
})
