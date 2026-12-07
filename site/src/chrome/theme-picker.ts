import "@ui-sdk/web/select"

type Mode = "auto" | "dark" | "light"

const STORAGE_KEY = "artifact-theme"
const root = document.documentElement
const select = document.querySelector<HTMLElement>(".artifact-palette")
const modeButton = document.querySelector<HTMLButtonElement>(".artifact-mode")

function modesOf(palette: string): Mode[] {
  const item = select?.querySelector<HTMLElement>(`ui-select-item[value="${palette}"]`)
  return (item?.dataset.modes?.split(" ") ?? ["dark"]) as Mode[]
}

// The trigger keeps its server-rendered label, so it is updated by hand.
function showPalette(palette: string): void {
  const label = select?.querySelector(`ui-select-item[value="${palette}"]`)?.textContent
  const value = select?.querySelector("ui-select-value")
  if (label && value) value.textContent = label
}

function apply(palette: string, mode: Mode): void {
  showPalette(palette)
  const modes = modesOf(palette)
  const next = modes.includes(mode) ? mode : (modes[0] ?? "dark")
  root.dataset.palette = palette
  root.dataset.mode = next
  if (modeButton) {
    modeButton.textContent = "[" + next + "]"
    modeButton.disabled = modes.length < 2
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ palette, mode: next }))
  } catch {
    // storage can be unavailable (private mode); the choice still applies to this page
  }
}

// The inline head script may already have applied a saved choice; show it in the controls.
const startPalette = root.dataset.palette ?? "gruvbox"
const startMode = (root.dataset.mode ?? "auto") as Mode
select?.setAttribute("value", startPalette)
showPalette(startPalette)
if (modeButton) {
  modeButton.textContent = "[" + startMode + "]"
  modeButton.disabled = modesOf(startPalette).length < 2
}

select?.addEventListener("valuechange", (event) => {
  const { value } = (event as CustomEvent<{ value: string }>).detail
  apply(value, (root.dataset.mode ?? "auto") as Mode)
})

modeButton?.addEventListener("click", () => {
  const modes = modesOf(root.dataset.palette ?? "gruvbox")
  const current = modes.indexOf((root.dataset.mode ?? "auto") as Mode)
  apply(root.dataset.palette ?? "gruvbox", modes[(current + 1) % modes.length] ?? "auto")
})
