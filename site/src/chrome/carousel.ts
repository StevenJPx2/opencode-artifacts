import { addOverlayControl, makePager } from "./overlay.ts"

// Images written side by side (src/render/gallery.ts) sit in a row with the next one peeking in.
// Each swipe moves one image; a mouse drags. A small pager in the box's bottom-right corner shows
// where you are and steps through.
const DRAG_STEP_PX = 40
for (const carousel of Array.from(document.querySelectorAll<HTMLElement>(".artifact-carousel"))) {
  const figures = Array.from(carousel.querySelectorAll<HTMLElement>(":scope > figure"))
  const slides = figures.map((figure) => {
    const slide = document.createElement("div")
    slide.className = "artifact-carousel-slide"
    const anchor = figure.previousElementSibling
    figure.replaceWith(slide)
    if (anchor?.classList.contains("artifact-zoom-anchor")) slide.appendChild(anchor)
    slide.appendChild(figure)
    return slide
  })
  const box = document.createElement("div")
  box.className = "artifact-carousel-box"
  carousel.replaceWith(box)
  box.appendChild(carousel)

  const index = (): number => {
    let best = 0
    let distance = Infinity
    slides.forEach((slide, position) => {
      const away = Math.abs(slide.offsetLeft - carousel.offsetLeft - carousel.scrollLeft)
      if (away < distance) [best, distance] = [position, away]
    })
    return best
  }
  const go = (target: number): void => {
    const slide = slides[Math.max(0, Math.min(slides.length - 1, target))]
    if (slide) carousel.scrollTo({ left: slide.offsetLeft - carousel.offsetLeft, behavior: "smooth" })
  }
  const pager = makePager(slides.length, (by) => go(index() + by), "image")
  addOverlayControl(box, "bottom-right", pager.element)
  carousel.addEventListener("scroll", () => pager.set(index()), { passive: true })

  let drag: { x: number; left: number; from: number; moved: boolean } | undefined
  carousel.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return
    drag = { x: event.clientX, left: carousel.scrollLeft, from: index(), moved: false }
  })
  carousel.addEventListener("pointermove", (event) => {
    if (!drag) return
    const dx = event.clientX - drag.x
    if (!drag.moved && Math.abs(dx) < 4) return
    if (!drag.moved) {
      drag.moved = true
      carousel.setPointerCapture(event.pointerId)
      carousel.classList.add("is-dragging")
    }
    carousel.scrollLeft = drag.left - dx
  })
  const end = (event: PointerEvent): void => {
    if (!drag) return
    const { moved, from, x } = drag
    drag = undefined
    if (!moved) return
    carousel.classList.remove("is-dragging")
    const dx = event.clientX - x
    go(Math.abs(dx) > DRAG_STEP_PX ? from + (dx < 0 ? 1 : -1) : from)
    // The drag ends with a click on the image under the pointer; it isn't one.
    carousel.addEventListener("click", (click) => click.stopPropagation(), { capture: true, once: true })
  }
  carousel.addEventListener("pointerup", end)
  carousel.addEventListener("pointercancel", end)
}
