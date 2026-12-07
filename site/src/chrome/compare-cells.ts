// Table cell order for sorting: numbers (with thousands separators, currency or a percent sign)
// compare as numbers, everything else as text in natural order ("item 2" before "item 10").
const NUMBER = /^[-+]?[$€£¥]?\s*[-+]?\d[\d,]*(?:\.\d+)?\s*%?$/

function asNumber(text: string): number | undefined {
  const trimmed = text.trim()
  if (!NUMBER.test(trimmed)) return undefined
  const value = Number(trimmed.replace(/[^\d.+-]/g, ""))
  return Number.isFinite(value) ? value : undefined
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" })

export function compareCells(a: string, b: string): number {
  const left = asNumber(a)
  const right = asNumber(b)
  if (left !== undefined && right !== undefined) return left - right
  // Empty cells sort after filled ones in ascending order.
  if (!a.trim() || !b.trim()) return Number(!a.trim()) - Number(!b.trim())
  return collator.compare(a, b)
}
