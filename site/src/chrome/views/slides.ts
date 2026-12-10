import { addOverlayControl, makePager } from "../overlay.ts"
import type { View } from "./types.ts"

// Slides: the body split into one screen per slide. Lines (---) split it when there are any,
// otherwise each ## section is a slide and what comes before the first one is the cover.
// ← → Space PageUp PageDown Home End and swipes move; #slide-N links to a slide.
function split(main: HTMLElement): Element[][] {
  const blocks = Array.from(main.children)
  const byRule = blocks.some((block) => block.tagName === "HR")
  const slides: Element[][] = [[]]
  for (const block of blocks) {
    if (byRule && block.tagName === "HR") {
      slides.push([])
      continue
    }
    if (!byRule && block.tagName === "H2" && (slides.at(-1)?.length ?? 0) > 0) slides.push([])
    slides.at(-1)?.push(block)
  }
  return slides.filter((slide) => slide.length > 0)
}

const SWIPE_PX = 50

export function slidesView(): View {
  let deck: HTMLElement | undefined
  let original: Element[] = []
  let current = 0
  let cleanup: (() => void)[] = []

  const show = (index: number, slides: HTMLElement[], pager: { set: (i: number) => void }): void => {
    current = Math.max(0, Math.min(slides.length - 1, index))
    slides.forEach((slide, position) => {
      slide.hidden = position !== current
      if (position === current) slide.scrollTop = 0
    })
    pager.set(current)
    history.replaceState(history.state, "", location.pathname + location.search + "#slide-" + (current + 1))
  }

  return {
    enter(main) {
      original = Array.from(main.children)
      deck = document.createElement("div")
      deck.className = "artifact-deck"
      const slides = split(main).map((blocks, index) => {
        const slide = document.createElement("section")
        slide.className = "artifact-slide"
        slide.setAttribute("aria-roledescription", "slide")
        slide.setAttribute("aria-label", String(index + 1))
        if (index === 0 && blocks[0]?.tagName === "H1") slide.classList.add("is-cover")
        const inner = document.createElement("div")
        inner.className = "artifact-slide-body"
        for (const block of blocks) inner.appendChild(block)
        slide.appendChild(inner)
        return slide
      })
      for (const slide of slides) deck.appendChild(slide)
      main.appendChild(deck)
      const pager = makePager(slides.length, (by) => show(current + by, slides, pager), "slide")
      addOverlayControl(deck, "bottom-right", pager.element)
      const start = Number(/^#slide-(\d+)$/.exec(location.hash)?.[1] ?? 1) - 1
      show(start, slides, pager)

      const onKey = (event: KeyboardEvent): void => {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
        if ((event.target as Element).closest("input, textarea, select, [contenteditable], ui-menu-content")) return
        const step: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, " ": event.shiftKey ? -1 : 1, PageDown: 1, PageUp: -1 }
        if (event.key in step) show(current + (step[event.key] ?? 0), slides, pager)
        else if (event.key === "Home") show(0, slides, pager)
        else if (event.key === "End") show(slides.length - 1, slides, pager)
        else return
        event.preventDefault()
      }
      let touch: { x: number; y: number } | undefined
      const onTouchStart = (event: TouchEvent): void => {
        const point = event.touches[0]
        touch = event.touches.length === 1 && point ? { x: point.clientX, y: point.clientY } : undefined
      }
      const onTouchEnd = (event: TouchEvent): void => {
        const point = event.changedTouches[0]
        if (!touch || !point || (event.target as Element).closest(".artifact-carousel, .artifact-table, pre, .artifact-zoom-view")) return
        const dx = point.clientX - touch.x
        if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > 2 * Math.abs(point.clientY - touch.y))
          show(current + (dx < 0 ? 1 : -1), slides, pager)
      }
      document.addEventListener("keydown", onKey)
      deck.addEventListener("touchstart", onTouchStart, { passive: true })
      deck.addEventListener("touchend", onTouchEnd, { passive: true })
      cleanup = [() => document.removeEventListener("keydown", onKey)]
    },
    leave(main) {
      for (const block of original) main.appendChild(block)
      deck?.remove()
      deck = undefined
      for (const undo of cleanup) undo()
      cleanup = []
      if (location.hash.startsWith("#slide-")) history.replaceState(history.state, "", location.pathname + location.search)
    },
  }
}
