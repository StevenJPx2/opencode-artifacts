import { add } from "./dom.ts"
import type { View } from "./types.ts"

// Outline: every ## and ### section folds under its heading, closed, so the page reads as its
// list of headings; a bar opens or closes them all. A link to a heading opens the sections around it.
function bar(main: HTMLElement): HTMLElement {
  const element = document.createElement("div")
  element.className = "artifact-outline-bar"
  const make = (text: string, open: boolean): HTMLButtonElement => {
    const control = document.createElement("button")
    control.type = "button"
    control.className = "artifact-zoom-button"
    control.textContent = text
    control.addEventListener("click", () => {
      for (const section of Array.from(main.querySelectorAll<HTMLDetailsElement>("details.artifact-outline-section"))) section.open = open
    })
    return control
  }
  add(element, make("open all", true), make("close all", false))
  return element
}

function reveal(main: HTMLElement): void {
  const target = location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null
  if (!target || !main.contains(target)) return
  for (let node: Element | null = target; node && node !== main; node = node.parentElement) {
    if (node instanceof HTMLDetailsElement) node.open = true
  }
  target.scrollIntoView()
}

export function outlineView(): View {
  let original: ChildNode[] = []
  let onHash: (() => void) | undefined
  return {
    enter(main) {
      original = Array.from(main.childNodes)
      const root = document.createElement("div")
      root.className = "artifact-outline"
      let level2: HTMLElement | undefined
      let level3: HTMLElement | undefined
      const section = (heading: Element, into: HTMLElement): HTMLElement => {
        const details = document.createElement("details")
        details.className = "artifact-outline-section"
        const summary = document.createElement("summary")
        summary.appendChild(heading)
        const body = document.createElement("div")
        body.className = "artifact-outline-body"
        add(details, summary, body)
        into.appendChild(details)
        return body
      }
      for (const node of original) {
        if (node instanceof Element && node.tagName === "H2") {
          level2 = section(node, root)
          level3 = undefined
        } else if (node instanceof Element && node.tagName === "H3") level3 = section(node, level2 ?? root)
        else (level3 ?? level2 ?? root).appendChild(node)
      }
      // The page title stays above the bar.
      const title = root.firstElementChild?.tagName === "H1" ? root.firstElementChild : null
      add(main, ...(title ? [title] : []), bar(main), root)
      reveal(main)
      onHash = () => reveal(main)
      addEventListener("hashchange", onHash)
    },
    leave(main) {
      if (onHash) removeEventListener("hashchange", onHash)
      for (const node of original) main.appendChild(node)
      main.querySelector(".artifact-outline")?.remove()
      main.querySelector(".artifact-outline-bar")?.remove()
    },
  }
}
