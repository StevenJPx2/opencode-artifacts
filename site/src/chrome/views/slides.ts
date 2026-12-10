import { addOverlayControl, makePager } from "../overlay.ts"
import { layOut, sections } from "./layout.ts"
import type { View } from "./types.ts"
import { add } from "./dom.ts"

// Slides: the page as a deck (layout: src/chrome/views/layout.ts).
// Keys: ← → Space PageUp PageDown Home End move; a number then Enter jumps; O overview; F full
// screen; B blacks the screen; ? lists the keys; Esc closes what's open.
// Swipes move on touch. #slide-N links to a slide.
const SWIPE_PX = 50
const KEYS: [string, string][] = [
  ["→ Space PageDown", "Next slide"],
  ["← Shift+Space PageUp", "Previous slide"],
  ["Home / End", "First / last slide"],
  ["3 Enter", "Go to slide 3"],
  ["O", "Overview of every slide"],
  ["F", "Full screen"],
  ["B", "Black screen"],
  ["?", "These keys"],
  ["Esc", "Close what's open"],
]

// A still copy of a slide for the overview.
function still(slide: HTMLElement): HTMLElement {
  const copy = slide.cloneNode(true) as HTMLElement
  copy.hidden = false
  copy.removeAttribute("aria-roledescription")
  copy.inert = true
  for (const element of Array.from(copy.querySelectorAll("[id]"))) element.removeAttribute("id")
  return copy
}

function button(label: string, text: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement("button")
  element.type = "button"
  element.className = "artifact-zoom-button"
  element.textContent = text
  element.setAttribute("aria-label", label)
  element.addEventListener("click", onClick)
  return element
}

export function slidesView(): View {
  let undo: (() => void)[] = []
  let original: ChildNode[] = []

  return {
    enter(main) {
      original = Array.from(main.childNodes)
      const parts = sections(main)
      const deck = document.createElement("div")
      deck.className = "artifact-deck"
      main.appendChild(deck)
      const slides = parts.flatMap((section, index) => layOut(deck, section, index === 0 && section[0]?.tagName === "H1"))
      slides.forEach((slide, index) => slide.setAttribute("aria-label", index + 1 + " of " + slides.length))

      const progress = document.createElement("div")
      progress.className = "artifact-deck-progress"
      deck.appendChild(progress)
      let current = 0
      const pager = makePager(slides.length, (by) => go(current + by), "slide")
      addOverlayControl(deck, "bottom-right", pager.element)

      const go = (index: number): void => {
        current = Math.max(0, Math.min(slides.length - 1, index))
        slides.forEach((slide, position) => {
          slide.hidden = position !== current
          if (position === current) slide.scrollTop = 0
        })
        pager.set(current)
        progress.style.setProperty("--progress", String((current + 1) / slides.length))
        history.replaceState(history.state, "", location.pathname + location.search + "#slide-" + (current + 1))
      }
      // Overview, help and black screen are layers over the deck.
      const layer = (name: string): HTMLElement => {
        const element = document.createElement("div")
        element.className = "artifact-deck-layer " + name
        element.hidden = true
        deck.appendChild(element)
        return element
      }
      const overview = layer("artifact-deck-overview")
      const help = layer("artifact-deck-help")
      const black = layer("artifact-deck-black")
      help.innerHTML = "<h2>Keys</h2><dl></dl>"
      const list = help.querySelector("dl")
      for (const [keys, does] of KEYS) {
        const term = document.createElement("dt")
        term.textContent = keys
        const detail = document.createElement("dd")
        detail.textContent = does
        if (list) add(list, term, detail)
      }
      const closeLayers = (): boolean => {
        const open = [overview, help, black].filter((element) => !element.hidden)
        for (const element of open) element.hidden = true
        return open.length > 0
      }
      const showOverview = (): void => {
        overview.replaceChildren(
          ...slides.map((slide, index) => {
            const tile = document.createElement("button")
            tile.type = "button"
            tile.className = "artifact-deck-tile"
            tile.toggleAttribute("aria-current", index === current)
            tile.setAttribute("aria-label", "Slide " + (index + 1))
            const frame = document.createElement("div")
            frame.className = "artifact-deck-tile-frame"
            frame.appendChild(still(slide))
            const number = document.createElement("span")
            number.textContent = String(index + 1)
            add(tile, frame, number)
            tile.addEventListener("click", () => {
              overview.hidden = true
              go(index)
            })
            return tile
          }),
        )
        overview.hidden = false
        overview.querySelector<HTMLElement>("[aria-current]")?.focus()
      }

      const tools = document.createElement("div")
      tools.className = "artifact-deck-tools"
      add(
        tools,
        button("Overview (O)", "▦", () => {
          if (overview.hidden) showOverview()
          else overview.hidden = true
        }),
        button("Full screen (F)", "⛶", () => fullScreen()),
        button("Keys (?)", "?", () => (help.hidden = !help.hidden)),
      )
      addOverlayControl(deck, "bottom-left", tools)
      const fullScreen = (): void => {
        if (document.fullscreenElement) void document.exitFullscreen()
        else void deck.requestFullscreen?.().catch(() => {})
      }

      let typed = ""
      const onKey = (event: KeyboardEvent): void => {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
        if ((event.target as Element).closest("input, textarea, select, [contenteditable], ui-menu-content, .artifact-zoom.is-open")) return
        const key = event.key
        if (/^[0-9]$/.test(key)) {
          typed += key
          return
        }
        if (key === "Enter" && typed) go(Number(typed) - 1)
        else if (key === "Escape") {
          if (!closeLayers()) return
        } else if (key === "ArrowRight" || key === "PageDown" || (key === " " && !event.shiftKey)) go(current + 1)
        else if (key === "ArrowLeft" || key === "PageUp" || (key === " " && event.shiftKey)) go(current - 1)
        else if (key === "Home") go(0)
        else if (key === "End") go(slides.length - 1)
        else if (key === "o" || key === "O") {
          if (overview.hidden) showOverview()
          else overview.hidden = true
        } else if (key === "f" || key === "F") fullScreen()
        else if (key === "b" || key === "B") black.hidden = !black.hidden
        else if (key === "?") help.hidden = !help.hidden
        else return
        typed = ""
        event.preventDefault()
      }
      let touch: { x: number; y: number } | undefined
      const onTouchStart = (event: TouchEvent): void => {
        const point = event.touches[0]
        touch = event.touches.length === 1 && point ? { x: point.clientX, y: point.clientY } : undefined
      }
      const onTouchEnd = (event: TouchEvent): void => {
        const point = event.changedTouches[0]
        if (
          !touch ||
          !point ||
          (event.target as Element).closest(".artifact-carousel, .artifact-table, pre, .artifact-zoom-view, .artifact-deck-layer")
        )
          return
        const dx = point.clientX - touch.x
        if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > 2 * Math.abs(point.clientY - touch.y)) go(current + (dx < 0 ? 1 : -1))
      }
      document.addEventListener("keydown", onKey)
      deck.addEventListener("touchstart", onTouchStart, { passive: true })
      deck.addEventListener("touchend", onTouchEnd, { passive: true })
      undo.push(() => document.removeEventListener("keydown", onKey))
      // Diagrams measure their width again in their new place; the deck lays out again when the
      // window changes size.
      dispatchEvent(new Event("resize"))
      let width = innerWidth
      const onResize = (event: Event): void => {
        document.documentElement.dataset.slidesResize =
          (document.documentElement.dataset.slidesResize ?? "") + "," + event.isTrusted + innerWidth
        if (!event.isTrusted || Math.abs(innerWidth - width) < 40) return
        width = innerWidth
        const at = current
        this.leave(main)
        this.enter(main)
        go(at)
      }
      addEventListener("resize", onResize)
      undo.push(() => removeEventListener("resize", onResize))
      go(Number(/^#slide-(\d+)$/.exec(location.hash)?.[1] ?? 1) - 1)
    },
    leave(main) {
      for (const undoing of undo) undoing()
      undo = []
      for (const mark of Array.from(main.querySelectorAll(".artifact-slide-part"))) mark.remove()
      for (const picture of Array.from(main.querySelectorAll<HTMLElement | SVGElement>(".artifact-zoom-view > :is(svg, img)")))
        picture.style.removeProperty("max-height")
      for (const node of original) main.appendChild(node)
      main.querySelector(".artifact-deck")?.remove()
      if (location.hash.startsWith("#slide-")) history.replaceState(history.state, "", location.pathname + location.search)
    },
  }
}
