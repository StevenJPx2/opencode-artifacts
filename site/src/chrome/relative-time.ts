// "3 hours ago", "yesterday", "just now" in the reader's language.
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_536_000_000],
  ["month", 2_592_000_000],
  ["week", 604_800_000],
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
]

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" })
export function relativeTime(then: number, now: number): string {
  const elapsed = then - now
  for (const [unit, size] of UNITS) {
    if (Math.abs(elapsed) >= size) return relative.format(Math.round(elapsed / size), unit)
  }
  return "just now"
}
