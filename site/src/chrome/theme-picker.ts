import "@ui-sdk/web/menu"

type Mode = "auto" | "dark" | "light"

const STORAGE_KEY = "artifact-theme"
const root = document.documentElement
const menu = document.querySelector<HTMLElement>(".artifact-theme")
const palettes = document.querySelector<HTMLElement>(".artifact-theme-palettes")
const modes = document.querySelector<HTMLElement>(".artifact-theme-modes")
const button = document.querySelector<HTMLElement>(".artifact-theme-button")

// What the reader chose; previews change the page but not this.
let chosen = { palette: root.dataset.palette ?? "gruvbox", mode: (root.dataset.mode ?? "auto") as Mode }

function itemOf(palette: string): HTMLElement | null {
  return palettes?.querySelector<HTMLElement>(`ui-menu-radio-item[value="${palette}"]`) ?? null
}

function modesOf(palette: string): Mode[] {
  return (itemOf(palette)?.dataset.modes?.split(" ") ?? ["dark"]) as Mode[]
}

function fit(palette: string, mode: Mode): Mode {
  const allowed = modesOf(palette)
  return allowed.includes(mode) ? mode : (allowed[0] ?? "dark")
}

// The print view (src/chrome/views/print.ts) shows a palette's light scheme whatever was chosen.
function show(palette: string, mode: Mode): void {
  root.dataset.palette = palette
  root.dataset.mode = root.dataset.view === "print" && modesOf(palette).includes("light") ? "light" : fit(palette, mode)
}

// The button and the radio groups follow the chosen theme; unavailable modes are disabled.
function sync(): void {
  const item = itemOf(chosen.palette)
  const label = button?.querySelector(".artifact-theme-label")
  const mode = button?.querySelector(".artifact-theme-mode")
  if (label && item) label.textContent = item.textContent?.trim() ?? ""
  if (mode) mode.textContent = chosen.mode
  palettes?.setAttribute("value", chosen.palette)
  modes?.setAttribute("value", chosen.mode)
  const allowed = modesOf(chosen.palette)
  for (const option of Array.from(modes?.querySelectorAll<HTMLElement>("ui-menu-radio-item") ?? [])) {
    option.toggleAttribute("disabled", !allowed.includes(option.getAttribute("value") as Mode))
  }
}

function choose(palette: string, mode: Mode): void {
  chosen = { palette, mode: fit(palette, mode) }
  show(chosen.palette, chosen.mode)
  sync()
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(chosen))
  } catch {
    // storage can be unavailable (private mode); the choice still applies to this page
  }
}

function preview(row?: HTMLElement): void {
  const highlighted = row ?? menu?.querySelector<HTMLElement>("ui-menu-radio-item[data-highlighted]:not([data-disabled])")
  const value = highlighted?.getAttribute("value")
  if (!highlighted || !value) return show(chosen.palette, chosen.mode)
  if (palettes?.contains(highlighted)) show(value, chosen.mode)
  else show(chosen.palette, value as Mode)
}

sync()

palettes?.addEventListener("valuechange", (event) => choose((event as CustomEvent<{ value: string }>).detail.value, chosen.mode))
modes?.addEventListener("valuechange", (event) => choose(chosen.palette, (event as CustomEvent<{ value: string }>).detail.value as Mode))

// Moving through the rows previews each theme on the page; closing without choosing reverts.
if (menu && button) {
  new MutationObserver(() => (button.hasAttribute("data-open") ? preview() : show(chosen.palette, chosen.mode))).observe(menu, {
    subtree: true,
    attributes: true,
    attributeFilter: ["data-highlighted", "data-open"],
  })
  // The pointer previews directly too, wherever it is over a row (text, swatch or padding), without
  // relying on the menu's highlight tracking; leaving the rows falls back to the highlighted one.
  const content = menu.querySelector<HTMLElement>(".artifact-theme-menu")
  content?.addEventListener("pointerover", (event) => {
    const row = (event.target as Element).closest<HTMLElement>("ui-menu-radio-item:not([data-disabled])")
    if (row) preview(row)
  })
  content?.addEventListener("pointerleave", () => preview())
}
