// Opens and closes the expanded view of diagrams: a panel over the dimmed page with zoom controls.
// Opening adds a history entry, so the browser's back button closes it too; Escape and the close
// button go back to the page. Zoom: the buttons, + / - / 0, or Ctrl/⌘ + wheel; the view scrolls,
// and a mouse can drag it.
const ZOOM_STEPS = [0.5, 0.75, 1, 1.5, 2, 3, 4] as const

// Width in px at which the diagram fills the panel's largest view, up to twice its own size.
function fitWidth(view: HTMLElement, svg: SVGSVGElement): number {
  const box = svg.viewBox.baseVal
  const natural = box && box.width > 0 ? box.width : view.clientWidth
  const ratio = box && box.width > 0 ? box.height / box.width : 0.6
  const style = getComputedStyle(view)
  const panel = view.parentElement
  const toolbar = panel?.querySelector<HTMLElement>(".artifact-zoom-tools")?.offsetHeight ?? 0
  const maxPanel = panel ? parseFloat(getComputedStyle(panel).maxHeight) : innerHeight
  const width = view.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
  const height = maxPanel - toolbar - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - 2
  return Math.max(1, Math.min(natural * 2, width, height / ratio))
}

function zoomButton(label: string, text: string): HTMLButtonElement {
  const element = document.createElement("button")
  element.type = "button"
  element.className = "artifact-zoom-button"
  element.setAttribute("aria-label", label)
  element.textContent = text
  return element
}

// Builds the toolbar once per figure and returns a setter for its zoom step.
function addTools(figure: HTMLElement): (step: number) => void {
  const toolbar = document.createElement("div")
  toolbar.className = "artifact-zoom-tools"
  const zoomOut = zoomButton("Zoom out", "−")
  const zoomLevel = zoomButton("Fit to view", "fit")
  const zoomIn = zoomButton("Zoom in", "+")
  for (const control of [zoomOut, zoomLevel, zoomIn]) toolbar.appendChild(control)
  const closeLink = figure.querySelector(".artifact-zoom-close")
  if (closeLink) toolbar.appendChild(closeLink)
  figure.insertBefore(toolbar, figure.firstChild)
  const view = document.createElement("div")
  view.className = "artifact-zoom-view"
  const svg = figure.querySelector<SVGSVGElement>(":scope > svg")
  if (svg) {
    figure.insertBefore(view, svg)
    view.appendChild(svg)
  }
  addDrag(view)
  let step: number = ZOOM_STEPS.indexOf(1)
  const set = (next: number): void => {
    step = Math.max(0, Math.min(ZOOM_STEPS.length - 1, next))
    const zoom = ZOOM_STEPS[step] ?? 1
    if (svg) svg.style.width = Math.round(fitWidth(view, svg) * zoom) + "px"
    zoomLevel.textContent = zoom === 1 ? "fit" : Math.round(zoom * 100) + "%"
    zoomOut.disabled = step === 0
    zoomIn.disabled = step === ZOOM_STEPS.length - 1
  }
  zoomOut.addEventListener("click", () => set(step - 1))
  zoomIn.addEventListener("click", () => set(step + 1))
  zoomLevel.addEventListener("click", () => set(ZOOM_STEPS.indexOf(1)))
  figure.addEventListener("keydown", (event) => {
    if (event.key === "+" || event.key === "=") set(step + 1)
    else if (event.key === "-") set(step - 1)
    else if (event.key === "0") set(ZOOM_STEPS.indexOf(1))
  })
  figure.addEventListener(
    "wheel",
    (event) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      set(step + (event.deltaY < 0 ? 1 : -1))
    },
    { passive: false },
  )
  return set
}

// A mouse drags the view around; touch keeps its own scrolling.
function addDrag(view: HTMLElement): void {
  let from: { x: number; y: number; left: number; top: number } | undefined
  view.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse" || (event.target as Element).closest("button, a")) return
    from = { x: event.clientX, y: event.clientY, left: view.scrollLeft, top: view.scrollTop }
    view.setPointerCapture(event.pointerId)
    view.classList.add("is-dragging")
  })
  view.addEventListener("pointermove", (event) => {
    if (!from) return
    view.scrollLeft = from.left - (event.clientX - from.x)
    view.scrollTop = from.top - (event.clientY - from.y)
  })
  const stop = (): void => {
    from = undefined
    view.classList.remove("is-dragging")
  }
  view.addEventListener("pointerup", stop)
  view.addEventListener("pointercancel", stop)
}
const root = document.documentElement
const figures = Array.from(document.querySelectorAll<HTMLElement>(".artifact-zoom"))

if (figures.length > 0) {
  root.dataset.zoomScript = ""
  let open: HTMLElement | undefined
  const zooms = new Map(figures.map((figure) => [figure, addTools(figure)]))

  const show = (figure: HTMLElement | undefined): void => {
    open?.classList.remove("is-open")
    open?.style.removeProperty("height")
    // Zoom belongs to the expanded view; the diagram goes back to its page size.
    open?.querySelector<SVGSVGElement>(".artifact-zoom-view > svg")?.style.removeProperty("width")
    open = figure
    figure?.classList.add("is-open")
    root.style.overflow = figure ? "hidden" : ""
    if (figure) {
      figure.tabIndex = -1
      zooms.get(figure)?.(ZOOM_STEPS.indexOf(1))
      // The panel keeps its fitted size while zooming; the view scrolls instead.
      figure.style.height = figure.offsetHeight + "px"
    }
    if (figure) figure.querySelector<HTMLElement>(".artifact-zoom-close")?.focus({ preventScroll: true })
  }
  const fromHash = (): HTMLElement | undefined => figures.find((figure) => "#" + figure.id === decodeURIComponent(location.hash))

  const close = (): void => {
    const figure = open
    if (!figure) return
    if (history.state?.zoom === figure.id) history.back()
    else {
      history.replaceState(null, "", location.pathname + location.search)
      show(undefined)
    }
    figure.querySelector<HTMLElement>(".artifact-zoom-open")?.focus({ preventScroll: true })
  }

  for (const figure of figures) {
    figure.querySelector(".artifact-zoom-open")?.addEventListener("click", (event) => {
      event.preventDefault()
      history.pushState({ zoom: figure.id }, "", "#" + figure.id)
      show(figure)
    })
    figure.querySelector(".artifact-zoom-close")?.addEventListener("click", (event) => {
      event.preventDefault()
      close()
    })
  }
  // A click on the dimmed page closes the view, and goes no further.
  document.addEventListener(
    "click",
    (event) => {
      if (!open || open.contains(event.target as Node)) return
      event.preventDefault()
      event.stopPropagation()
      close()
    },
    { capture: true },
  )
  addEventListener("popstate", () => show(fromHash()))
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && open) {
      event.preventDefault()
      close()
    }
  })
  // A link to a diagram (url#mermaid1) opens it.
  show(fromHash())
}
