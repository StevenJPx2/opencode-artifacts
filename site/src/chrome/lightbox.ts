// Opens and closes the expanded view of diagrams: a panel over the dimmed page with zoom controls.
// Opening adds a history entry, so the browser's back button closes it too; Escape and the close
// button go back to the page. Zoom: the buttons, + / - / 0, or Ctrl/⌘ + wheel; the view scrolls,
// and a mouse can drag it.
type Media = SVGSVGElement | HTMLImageElement

// Natural width and height/width ratio of a diagram or image, once known.
function shape(media: Media): { natural: number; ratio: number } | undefined {
  if (media instanceof HTMLImageElement) {
    return media.naturalWidth > 0 ? { natural: media.naturalWidth, ratio: media.naturalHeight / media.naturalWidth } : undefined
  }
  const box = media.viewBox.baseVal
  return box && box.width > 0 ? { natural: box.width, ratio: box.height / box.width } : undefined
}

const ZOOM_STEPS = [0.5, 0.75, 1, 1.5, 2, 3, 4] as const

// Width in px at which the diagram fills the panel's largest view, up to twice its own size.
function fitWidth(view: HTMLElement, svg: Media): number {
  const size = shape(svg)
  const natural = size?.natural ?? view.clientWidth
  const ratio = size?.ratio ?? 0.6
  const style = getComputedStyle(view)
  const panel = view.parentElement
  const toolbar =
    (panel?.querySelector<HTMLElement>(".artifact-zoom-tools")?.offsetHeight ?? 0) +
    (panel?.querySelector<HTMLElement>(":scope > .artifact-zoom-thumbs")?.offsetHeight ?? 0)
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

// A row of zoom buttons for one size of the diagram. base gives the width at "fit"; at fit on the
// page the diagram keeps its own layout width.
type Zoom = { bar: HTMLElement; set: (step: number) => void; step: () => number; apply: () => void }
const FIT = ZOOM_STEPS.indexOf(1)

function makeZoom(svg: Media | null, base: () => number | undefined, className: string): Zoom {
  const bar = document.createElement("div")
  bar.className = className
  const zoomOut = zoomButton("Zoom out", "−")
  const zoomLevel = zoomButton("Fit", "fit")
  const zoomIn = zoomButton("Zoom in", "+")
  for (const control of [zoomOut, zoomLevel, zoomIn]) bar.appendChild(control)
  let step = FIT
  const apply = (): void => {
    const zoom = ZOOM_STEPS[step] ?? 1
    const width = base()
    if (svg) {
      if (width === undefined) svg.style.removeProperty("width")
      else svg.style.width = Math.round(width * zoom) + "px"
      svg.toggleAttribute("data-sized", width !== undefined)
    }
    zoomLevel.textContent = zoom === 1 ? "fit" : Math.round(zoom * 100) + "%"
    zoomOut.disabled = step === 0
    zoomIn.disabled = step === ZOOM_STEPS.length - 1
    bar.dispatchEvent(new CustomEvent("zoom", { detail: zoom }))
  }
  const set = (next: number): void => {
    step = Math.max(0, Math.min(ZOOM_STEPS.length - 1, next))
    apply()
  }
  zoomOut.addEventListener("click", () => set(step - 1))
  zoomIn.addEventListener("click", () => set(step + 1))
  zoomLevel.addEventListener("click", () => set(FIT))
  return { bar, set, step: () => step, apply }
}

// The diagram's width on the page at fit: its own layout width, or wider when that would leave it
// shorter than MIN_PAGE_HEIGHT (a long left-to-right chart on a phone); it then scrolls sideways.
// Undefined leaves the layout width alone.
const MIN_PAGE_HEIGHT = 160
function pageWidth(view: HTMLElement, svg: Media, zoomed: boolean): number | undefined {
  // The width the page lays it out at, measured while no width of ours is set.
  if (!svg.hasAttribute("data-sized") || svg.dataset.layoutWidth === undefined) {
    const width = svg.hasAttribute("data-sized") ? 0 : svg.getBoundingClientRect().width
    if (width > 0) svg.dataset.layoutWidth = String(width)
  }
  const layout = Number(svg.dataset.layoutWidth) || view.clientWidth
  const ratio = svg instanceof HTMLImageElement ? 0 : (shape(svg)?.ratio ?? 0)
  if (ratio === 0 || layout * ratio >= MIN_PAGE_HEIGHT) return zoomed ? layout : undefined
  return MIN_PAGE_HEIGHT / ratio
}

// Wraps the diagram in a scrolling view and gives it two sets of zoom controls: one in its corner
// on the page, one in the expanded view's toolbar. Each keeps its own level.
function addTools(figure: HTMLElement): { page: Zoom; expanded: Zoom } {
  const view = document.createElement("div")
  view.className = "artifact-zoom-view"
  const svg = figure.querySelector<Media>(":scope > svg, :scope > img")
  if (svg) {
    figure.insertBefore(view, svg)
    view.appendChild(svg)
  }
  addDrag(view)
  const page = makeZoom(svg, () => (svg ? pageWidth(view, svg, page.step() !== FIT) : undefined), "artifact-zoom-inline")
  // Whenever the diagram is wider than its box (zoomed, or widened to its minimum height), it
  // scrolls and drags; a click then no longer expands it.
  page.bar.addEventListener("zoom", () => figure.classList.toggle("is-zoomed", svg?.hasAttribute("data-sized") ?? false))
  const expand = zoomButton("Expand view", "⤢")
  expand.addEventListener("click", () => figure.querySelector<HTMLElement>(".artifact-zoom-open")?.click())
  page.bar.appendChild(expand)
  page.bar.addEventListener("pointerdown", () => page.bar.setAttribute("data-active", ""))
  document.addEventListener("pointerdown", (event) => {
    if (!page.bar.contains(event.target as Node)) page.bar.removeAttribute("data-active")
  })
  figure.appendChild(page.bar)

  const expanded = makeZoom(svg, () => (svg ? fitWidth(view, svg) : undefined), "artifact-zoom-tools")
  const closeLink = figure.querySelector(".artifact-zoom-close")
  if (closeLink) expanded.bar.appendChild(closeLink)
  figure.insertBefore(expanded.bar, figure.firstChild)
  addKeys(figure, expanded)
  addEventListener(
    "resize",
    () => {
      if (svg) delete svg.dataset.layoutWidth
      svg?.removeAttribute("data-sized")
      svg?.style.removeProperty("width")
      page.apply()
    },
    { passive: true },
  )
  if (svg instanceof HTMLImageElement && !svg.complete) svg.addEventListener("load", () => page.apply(), { once: true })
  page.apply()
  return { page, expanded }
}

// In the expanded view: + / - / 0, and Ctrl/⌘ + wheel.
function addKeys(figure: HTMLElement, zoom: Zoom): void {
  figure.addEventListener("keydown", (event) => {
    if (!figure.classList.contains("is-open")) return
    if (event.key === "+" || event.key === "=") zoom.set(zoom.step() + 1)
    else if (event.key === "-") zoom.set(zoom.step() - 1)
    else if (event.key === "0") zoom.set(FIT)
  })
  figure.addEventListener(
    "wheel",
    (event) => {
      if (!figure.classList.contains("is-open") || (!event.ctrlKey && !event.metaKey)) return
      event.preventDefault()
      zoom.set(zoom.step() + (event.deltaY < 0 ? 1 : -1))
    },
    { passive: false },
  )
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

  // Adjacent figures (data-gallery, from src/render/gallery.ts) page through each other: ‹ › in the
  // toolbar, ← →, a swipe at fit on touch, and a row of thumbnails shared by the group.
  const galleries = new Map<string, HTMLElement[]>()
  for (const figure of figures) {
    const name = figure.dataset.gallery
    if (name) galleries.set(name, [...(galleries.get(name) ?? []), figure])
  }
  const membersOf = (figure: HTMLElement): HTMLElement[] => galleries.get(figure.dataset.gallery ?? "") ?? []
  const go = (figure: HTMLElement, step: number): void => {
    const members = membersOf(figure)
    const target = members[members.indexOf(figure) + step]
    if (!target) return
    history.replaceState({ zoom: target.id }, "", "#" + target.id)
    show(target)
  }
  const strips = new Map<string, HTMLElement>()
  for (const [name, members] of galleries) {
    const strip = document.createElement("div")
    strip.className = "artifact-zoom-thumbs"
    members.forEach((member, index) => {
      const thumb = document.createElement("button")
      thumb.type = "button"
      thumb.className = "artifact-zoom-thumb"
      thumb.setAttribute("aria-label", "Show item " + (index + 1))
      const media = member.querySelector(".artifact-zoom-view > svg, .artifact-zoom-view > img")
      if (media) {
        const copy = media.cloneNode(true) as Element
        copy.removeAttribute("id")
        if (copy instanceof HTMLElement || copy instanceof SVGElement) copy.style.removeProperty("width")
        copy.removeAttribute("data-sized")
        copy.setAttribute("aria-hidden", "true")
        thumb.appendChild(copy)
      }
      thumb.addEventListener("click", () => {
        if (open && open !== member) go(open, members.indexOf(member) - members.indexOf(open))
      })
      strip.appendChild(thumb)
    })
    strips.set(name, strip)
    for (const member of members) {
      const zoom = zooms.get(member)
      const tools = zoom?.expanded.bar
      if (!zoom || !tools) continue
      const previous = zoomButton("Previous", "‹")
      const count = document.createElement("span")
      count.className = "artifact-zoom-count"
      count.textContent = members.indexOf(member) + 1 + " / " + members.length
      const next = zoomButton("Next", "›")
      previous.disabled = member === members[0]
      next.disabled = member === members[members.length - 1]
      previous.addEventListener("click", () => go(member, -1))
      next.addEventListener("click", () => go(member, 1))
      const nav = document.createElement("div")
      nav.className = "artifact-zoom-nav"
      for (const part of [previous, count, next]) nav.appendChild(part)
      tools.insertBefore(nav, tools.querySelector(".artifact-zoom-close"))
      const view = member.querySelector<HTMLElement>(".artifact-zoom-view")
      let start: { x: number; y: number } | undefined
      view?.addEventListener(
        "touchstart",
        (event) => {
          const touch = event.touches[0]
          start = event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY } : undefined
        },
        { passive: true },
      )
      view?.addEventListener(
        "touchend",
        (event) => {
          const touch = event.changedTouches[0]
          if (!start || !touch || open !== member || zoom.expanded.step() !== FIT || view.scrollWidth > view.clientWidth + 1) return
          const dx = touch.clientX - start.x
          if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(touch.clientY - start.y)) go(member, dx < 0 ? 1 : -1)
        },
        { passive: true },
      )
    }
  }

  const show = (figure: HTMLElement | undefined): void => {
    open?.classList.remove("is-open")
    open?.style.removeProperty("height")
    // The diagram goes back to the size it had on the page.
    if (open) zooms.get(open)?.page.apply()
    open = figure
    figure?.classList.add("is-open")
    root.style.overflow = figure ? "hidden" : ""
    if (figure) {
      const strip = strips.get(figure.dataset.gallery ?? "")
      if (strip) {
        figure.appendChild(strip)
        const index = membersOf(figure).indexOf(figure)
        Array.from(strip.children).forEach((thumb, position) => thumb.toggleAttribute("aria-current", position === index))
      }
      figure.tabIndex = -1
      zooms.get(figure)?.expanded.set(FIT)
      // The panel keeps its fitted size while zooming; the view scrolls instead.
      figure.style.height = figure.offsetHeight + "px"
      strip?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "center" })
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
    if (open && (event.key === "ArrowLeft" || event.key === "ArrowRight") && membersOf(open).length > 0) {
      event.preventDefault()
      go(open, event.key === "ArrowLeft" ? -1 : 1)
    }
    if (event.key === "Escape" && open) {
      event.preventDefault()
      close()
    }
  })
  // A link to a diagram (url#mermaid1) opens it.
  show(fromHash())
}
