import { add } from "./dom.ts"

// Lays a section of the page out as one or more slides (src/chrome/views/slides.ts).
// - Sections start at each ## heading or --- line; what comes before the first ## is the cover.
// - A section too tall for the screen splits at its ### headings, packing as many as fit on each
//   slide; later parts repeat the section's title with "(2/3)".
// - On wide screens, a slide with both text and pictures (diagrams, images, carousels) puts the
//   pictures in a second column.
const MEDIA = ".artifact-zoom, .artifact-carousel-box, .artifact-zoom-anchor"
const WIDE = "(min-width: 56rem)"

export function sections(main: HTMLElement): Element[][] {
  const result: Element[][] = [[]]
  for (const block of Array.from(main.children)) {
    if (block.tagName === "HR" || block.tagName === "H2") {
      if ((result.at(-1)?.length ?? 0) > 0) result.push([])
      if (block.tagName === "HR") continue
    }
    result.at(-1)?.push(block)
  }
  return result.filter((section) => section.length > 0)
}

function chunks(section: Element[]): Element[][] {
  const result: Element[][] = [[]]
  for (const block of section) {
    if (block.tagName === "H3" && (result.at(-1)?.length ?? 0) > 0) result.push([])
    result.at(-1)?.push(block)
  }
  return result
}

function isMedia(block: Element): boolean {
  return block.matches(MEDIA)
}

function isHeading(block: Element): boolean {
  return /^H[1-6]$/.test(block.tagName)
}

// Fills a slide's body: headings at the top, then either one column or text beside pictures.
function fill(body: HTMLElement, blocks: Element[]): void {
  body.replaceChildren()
  body.classList.remove("is-split")
  const lead: Element[] = []
  let rest = blocks
  while (rest[0] && isHeading(rest[0]) && rest[0].tagName !== "H3") {
    lead.push(rest[0])
    rest = rest.slice(1)
  }
  const media = rest.filter(isMedia)
  const text = rest.filter((block) => !isMedia(block))
  const split = matchMedia(WIDE).matches && media.some((block) => !block.matches(".artifact-zoom-anchor")) && text.length > 0
  for (const block of lead) body.appendChild(block)
  if (!split) {
    for (const block of rest) body.appendChild(block)
    return
  }
  body.classList.add("is-split")
  const columns = document.createElement("div")
  columns.className = "artifact-slide-columns"
  const left = document.createElement("div")
  left.className = "artifact-slide-text"
  const right = document.createElement("div")
  right.className = "artifact-slide-aside"
  for (const block of text) left.appendChild(block)
  for (const block of media) right.appendChild(block)
  add(columns, left, right)
  body.appendChild(columns)
}

function makeSlide(): { slide: HTMLElement; body: HTMLElement } {
  const slide = document.createElement("section")
  slide.className = "artifact-slide"
  slide.setAttribute("aria-roledescription", "slide")
  const body = document.createElement("div")
  body.className = "artifact-slide-body"
  slide.appendChild(body)
  return { slide, body }
}

function overflows(slide: HTMLElement): boolean {
  return slide.scrollHeight > slide.clientHeight + 1
}

// A copy of the section's title for later parts: no id, no # link.
function continued(title: Element): Element {
  const copy = title.cloneNode(true) as Element
  copy.removeAttribute("id")
  copy.querySelector(".artifact-heading-anchor")?.remove()
  copy.classList.add("artifact-slide-continued")
  return copy
}

// Lays out one section into slides appended to deck. Slides must be visible while this runs.
export function layOut(deck: HTMLElement, section: Element[], cover: boolean): HTMLElement[] {
  const parts = chunks(section)
  const title = section[0]?.tagName === "H2" ? section[0] : undefined
  const slides: { slide: HTMLElement; blocks: Element[] }[] = []
  let current = makeSlide()
  let blocks: Element[] = []
  deck.appendChild(current.slide)
  // A part still too tall alone breaks into smaller pieces of its blocks.
  const queue = [...parts]
  const start = (): void => {
    slides.push({ slide: current.slide, blocks })
    current = makeSlide()
    deck.appendChild(current.slide)
    blocks = title ? [continued(title)] : []
  }
  const fresh = (): boolean =>
    blocks.length === 0 || (blocks.length === 1 && blocks[0]?.classList.contains("artifact-slide-continued") === true)
  let guard = 0
  while (queue.length > 0) {
    // Every pass places or splits something; the cap only guards against a layout that never settles.
    if (++guard > 2000) break
    const part = queue.shift() ?? []
    const tried = [...blocks, ...part]
    fill(current.body, tried)
    if (!overflows(current.slide)) {
      blocks = tried
      continue
    }
    if (!fresh()) {
      fill(current.body, blocks)
      start()
      queue.unshift(part)
      continue
    }
    if (part.length > 1) {
      const pieces: Element[][] = []
      for (const block of part) {
        const last = pieces.at(-1)
        // A heading stays with the block after it, and a picture with the text before it (they
        // sit side by side on wide screens).
        if (last && last.length === 1 && last[0] && isHeading(last[0])) last.push(block)
        else if (last && isMedia(block) && matchMedia(WIDE).matches && !last.some(isMedia)) last.push(block)
        else if (last && block.matches(".artifact-zoom") && last.at(-1)?.matches(".artifact-zoom-anchor")) last.push(block)
        else pieces.push([block])
      }
      if (pieces.length > 1) {
        fill(current.body, blocks)
        queue.unshift(...pieces)
        continue
      }
    }
    blocks = tried
  }
  slides.push({ slide: current.slide, blocks })
  if (slides.length > 1 && title) {
    slides.forEach(({ slide }, index) => {
      const heading = slide.querySelector(".artifact-slide-body > h2")
      const mark = document.createElement("span")
      mark.className = "artifact-slide-part"
      mark.textContent = " (" + (index + 1) + "/" + slides.length + ")"
      heading?.insertBefore(mark, heading.querySelector(".artifact-heading-anchor"))
    })
  }
  if (cover) {
    const first = slides[0]?.slide
    first?.classList.add("is-cover")
    // Only a title with a few lines of text is centred; anything more reads better left-aligned.
    if (first && section.every((block) => /^(H1|P|BLOCKQUOTE)$/.test(block.tagName)) && section.length <= 3)
      first.classList.add("is-centred")
  }
  return slides.map(({ slide }) => slide)
}
