// One layer of controls over a box (a diagram, a carousel, the expanded view). Controls go into its
// corners, side by side, so new ones never draw over each other. The layer lets clicks through
// everywhere but on the controls. Styles: src/styles/overlay.css.
export type Corner = "top-left" | "top-right" | "bottom-left" | "bottom-right"

export function addOverlayControl(box: HTMLElement, corner: Corner, control: HTMLElement): void {
  let layer = box.querySelector<HTMLElement>(":scope > .artifact-overlay")
  if (!layer) {
    layer = document.createElement("div")
    layer.className = "artifact-overlay"
    box.appendChild(layer)
  }
  let slot = layer.querySelector<HTMLElement>(`:scope > [data-corner="${corner}"]`)
  if (!slot) {
    slot = document.createElement("div")
    slot.className = "artifact-overlay-slot"
    slot.dataset.corner = corner
    layer.appendChild(slot)
  }
  slot.appendChild(control)
}

// A small pager: ‹, a segment per item (the current one stretched), ›. Past 8 items the
// segments give way to "n / N".
export type Pager = { element: HTMLElement; set: (index: number) => void }
const MAX_SEGMENTS = 8

export function makePager(count: number, step: (by: number) => void, label = "item"): Pager {
  const element = document.createElement("div")
  element.className = "artifact-pager"
  const button = (name: string, path: string, by: number): HTMLButtonElement => {
    const control = document.createElement("button")
    control.type = "button"
    control.setAttribute("aria-label", name)
    control.innerHTML = `<svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.5" /></svg>`
    control.addEventListener("click", () => step(by))
    return control
  }
  const previous = button("Previous " + label, "M6.5 1.5 3 5l3.5 3.5", -1)
  const next = button("Next " + label, "M3.5 1.5 7 5 3.5 8.5", 1)
  const track = document.createElement("span")
  track.className = count > MAX_SEGMENTS ? "artifact-pager-count" : "artifact-pager-segments"
  track.setAttribute("aria-live", "polite")
  const segments = count > MAX_SEGMENTS ? [] : Array.from({ length: count }, () => track.appendChild(document.createElement("i")))
  for (const part of [previous, track, next]) element.appendChild(part)
  const set = (index: number): void => {
    segments.forEach((segment, position) => segment.classList.toggle("is-current", position === index))
    if (segments.length === 0) track.textContent = index + 1 + " / " + count
    track.setAttribute("aria-label", label + " " + (index + 1) + " of " + count)
    previous.disabled = index === 0
    next.disabled = index === count - 1
  }
  set(0)
  return { element, set }
}
