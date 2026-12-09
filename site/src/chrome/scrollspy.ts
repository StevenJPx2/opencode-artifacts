const links = Array.from(document.querySelectorAll<HTMLAnchorElement>(".artifact-rail a, .artifact-strip-list a"))
const strip = document.querySelector<HTMLElement>(".artifact-strip")
const button = strip?.querySelector<HTMLButtonElement>(".artifact-strip-button")
const list = strip?.querySelector<HTMLElement>(".artifact-strip-list")
const stripLinks = Array.from(list?.querySelectorAll<HTMLAnchorElement>("a") ?? [])
const targets = [...new Set(links.map((link) => decodeURIComponent(link.hash.slice(1))))]
  .map((id) => document.getElementById(id))
  .filter((element): element is HTMLElement => element !== null)

const idOf = (link: HTMLAnchorElement): string => decodeURIComponent(link.hash.slice(1))
const depthOf = (link: HTMLAnchorElement): number => Number(link.parentElement?.dataset.depth ?? 0)

// The strip names the current section and the nearest shallower heading above it.
function label(id: string): void {
  if (!strip) return
  const index = stripLinks.findIndex((link) => idOf(link) === id)
  const link = stripLinks[index]
  if (!link) return
  const parent = stripLinks
    .slice(0, index)
    .reverse()
    .find((other) => depthOf(other) < depthOf(link))
  strip.querySelector(".artifact-strip-current")!.textContent = link.textContent
  strip.querySelector(".artifact-strip-parent")!.textContent = parent?.textContent ?? ""
}

function mark(id: string): void {
  for (const link of links) {
    if (idOf(link) === id) link.setAttribute("aria-current", "location")
    else link.removeAttribute("aria-current")
  }
  label(id)
}

// The current section is the last heading that has scrolled past the bars.
function update(): void {
  const line = strip !== null && getComputedStyle(strip).display !== "none" ? strip.getBoundingClientRect().bottom + 16 : 80
  let current = targets[0]
  for (const target of targets) {
    if (target.getBoundingClientRect().top <= line) current = target
    else break
  }
  const end = document.documentElement.scrollHeight - window.innerHeight
  if (window.scrollY >= end - 2) current = targets.at(-1)
  if (current) mark(current.id)
  fillSegments(line, end)
}

// One segment per section under the strip (subsections fold into theirs), sized by the section's
// length: read sections fill, the current one fills as it scrolls by.
const segments = Array.from(strip?.querySelectorAll<HTMLElement>(".artifact-strip-progress i") ?? [])
const starts = segments.map((segment) => document.getElementById(segment.dataset.at ?? ""))
function fillSegments(line: number, end: number): void {
  const tops = starts.map((start) => start?.getBoundingClientRect().top ?? 0)
  const bottom = end - window.scrollY + line
  segments.forEach((segment, index) => {
    const top = tops[index] ?? 0
    const next = tops[index + 1] ?? bottom
    // Each segment is as long as its section, so the strip shows how long each one is and fills
    // at the same pace throughout.
    segment.style.flexGrow = String(Math.max(1, next - top))
    const fill = window.scrollY >= end - 2 ? 1 : (line - top) / Math.max(1, next - top)
    segment.style.setProperty("--fill", String(Math.min(1, Math.max(0, fill))))
  })
}

// The strip sits flush under the top bar, whatever height the bar has on this screen.
const bar = document.querySelector<HTMLElement>(".artifact-bar")
if (bar && strip) {
  new ResizeObserver(() => document.documentElement.style.setProperty("--a-bar-height", bar.getBoundingClientRect().height + "px")).observe(
    bar,
  )
}

if (targets.length > 0) {
  addEventListener("scroll", update, { passive: true })
  addEventListener("resize", update, { passive: true })
  update()
}

function setOpen(open: boolean): void {
  if (!button || !list) return
  button.setAttribute("aria-expanded", String(open))
  list.hidden = !open
  document.documentElement.style.overflow = open ? "hidden" : ""
  if (open) list.querySelector<HTMLElement>("[aria-current]")?.scrollIntoView({ block: "center" })
}

button?.addEventListener("click", () => setOpen(list?.hidden === true))
for (const link of stripLinks) link.addEventListener("click", () => setOpen(false))
document.addEventListener("click", (event) => {
  if (strip && (event.target === strip || !strip.contains(event.target as Node))) setOpen(false)
})
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") setOpen(false)
})

// On a first visit with a mouse, the rail slides out once to show it holds the contents, then
// goes back. Scrolling or clicking puts it away early; hovering it keeps it open as usual.
const HINT_KEY = "artifact-rail-hinted"
const HINT_DELAY_MS = 400
const HINT_HOLD_MS = 850
const rail = document.querySelector<HTMLElement>(".artifact-rail")
function hintRail(element: HTMLElement): void {
  try {
    if (localStorage.getItem(HINT_KEY)) return
    localStorage.setItem(HINT_KEY, "1")
  } catch {
    return
  }
  const stop = (): void => {
    element.removeAttribute("data-hint")
  }
  setTimeout(() => {
    element.setAttribute("data-hint", "")
    setTimeout(stop, HINT_HOLD_MS)
    addEventListener("scroll", stop, { once: true, passive: true })
    addEventListener("pointerdown", stop, { once: true })
  }, HINT_DELAY_MS)
}
if (rail && getComputedStyle(rail).display !== "none" && matchMedia("(hover: hover) and (pointer: fine)").matches) hintRail(rail)
