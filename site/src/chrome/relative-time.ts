// "3 hours ago", "yesterday", "just now" in the reader's language.
const UNITS: [Intl.RelativeTimeFormatUnit, number, string][] = [
  ["year", 31_536_000_000, "y"],
  ["month", 2_592_000_000, "mo"],
  ["week", 604_800_000, "w"],
  ["day", 86_400_000, "d"],
  ["hour", 3_600_000, "h"],
  ["minute", 60_000, "m"],
]

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" })
export function relativeTime(then: number, now: number): string {
  const elapsed = then - now
  for (const [unit, size] of UNITS) {
    if (Math.abs(elapsed) >= size) return relative.format(Math.round(elapsed / size), unit)
  }
  return "just now"
}

// "3h", "2d", "now": the narrow form phones show in the top bar.
export function shortTime(then: number, now: number): string {
  const elapsed = Math.abs(now - then)
  for (const [, size, suffix] of UNITS) {
    if (elapsed >= size) return Math.round(elapsed / size) + suffix
  }
  return "now"
}
