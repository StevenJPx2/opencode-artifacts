import type { View } from "./types.ts"

// Print: the reading page made plain for paper. Disclosures open, the palette's light scheme,
// controls and the contents hidden (src/styles/views.css), and a button that opens the print
// dialog. Printing from any view looks the same (@media print).
export function printView(): View {
  let opened: HTMLDetailsElement[] = []
  let mode: string | undefined
  return {
    enter(main) {
      opened = Array.from(main.querySelectorAll<HTMLDetailsElement>("details:not([open])"))
      for (const details of opened) details.open = true
      const root = document.documentElement
      mode = root.dataset.mode
      const palette = document.querySelector(`.artifact-theme-palettes ui-menu-radio-item[value="${root.dataset.palette}"]`)
      if (palette?.getAttribute("data-modes")?.split(" ").includes("light")) root.dataset.mode = "light"
      const control = document.createElement("button")
      control.type = "button"
      control.className = "artifact-zoom-button artifact-print-button"
      control.textContent = "print or save as PDF"
      control.addEventListener("click", () => print())
      main.insertBefore(control, main.firstChild)
    },
    leave(main) {
      for (const details of opened) details.open = false
      opened = []
      if (mode) document.documentElement.dataset.mode = mode
      main.querySelector(".artifact-print-button")?.remove()
    },
  }
}
