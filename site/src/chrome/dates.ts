import { relativeTime, shortTime } from "./relative-time.ts"

// Top bar dates: relative ("3 h ago") in the reader's language, the exact local time on hover and
// for screen readers. Refreshed every minute so an open page stays right.
const exact = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" })

function refresh(): void {
  const now = Date.now()
  for (const time of document.querySelectorAll<HTMLTimeElement>(".artifact-stamp time")) {
    const then = Date.parse(time.dateTime)
    if (Number.isNaN(then)) continue
    time.textContent = relativeTime(then, now)
    time.dataset.short = shortTime(then, now)
    time.title = exact.format(then)
  }
}

refresh()
setInterval(refresh, 60_000)
