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
  body.classList.remove("is-split", "is-stacked")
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
  balance(body, columns, left, right, rest)
}

// Text and pictures share the width so neither side dwarfs the other: the split whose columns end
// closest in height wins. A few lines of text beside a big picture go above it instead.
const SPLITS = ["2fr 3fr", "1fr 1fr", "3fr 2fr"]
const STACK_BELOW = 0.5
const MIN_STACKED_PX = 200

function balance(body: HTMLElement, columns: HTMLElement, left: HTMLElement, right: HTMLElement, rest: Element[]): void {
  const slide = body.parentElement
  if (!slide) return
  let best = { split: SPLITS[0] ?? "", score: Infinity, text: 0, media: 0 }
  for (const split of SPLITS) {
    columns.style.gridTemplateColumns = split
    const text = left.offsetHeight
    const media = right.offsetHeight
    const score = Math.abs(text - media) / Math.max(text, media, 1) + (overflows(slide) ? 10 : 0)
    if (score < best.score) best = { split, score, text, media }
  }
  columns.style.gridTemplateColumns = best.split
  if (best.text >= STACK_BELOW * best.media) return
  columns.remove()
  body.classList.remove("is-split")
  body.classList.add("is-stacked")
  for (const block of rest) body.appendChild(block)
  // The picture gives up the height the slide is over by, down to MIN_STACKED_PX.
  const picture = rest
    .find((block) => block.matches(".artifact-zoom"))
    ?.querySelector<HTMLElement | SVGElement>(".artifact-zoom-view > :is(svg, img)")
  const over = slide.scrollHeight - slide.clientHeight
  if (picture && over > 0) {
    const height = picture.getBoundingClientRect().height - over - 4
    if (height >= MIN_STACKED_PX) picture.style.maxHeight = height + "px"
  }
  if (!overflows(slide)) return
  picture?.style.removeProperty("max-height")
  body.classList.remove("is-stacked")
  for (const block of rest) (isMedia(block) ? right : left).appendChild(block)
  body.appendChild(columns)
  body.classList.add("is-split")
}

const FILL_BEFORE_BREAK = 0.4

// A part's blocks in pieces: a heading stays with the block after it, and on wide screens a
// picture with the text before it (they sit side by side).
function piecesOf(part: Element[]): Element[][] {
  const pieces: Element[][] = []
  for (const block of part) {
    const last = pieces.at(-1)
    if (last && last.length === 1 && last[0] && isHeading(last[0])) last.push(block)
    else if (last && isMedia(block) && matchMedia(WIDE).matches && !last.some(isMedia)) last.push(block)
    else if (last && block.matches(".artifact-zoom") && last.at(-1)?.matches(".artifact-zoom-anchor")) last.push(block)
    else pieces.push([block])
  }
  return pieces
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
  // A slide holding only headings so far takes whatever comes next, so no slide is left with
  // just a title.
  const fresh = (): boolean => blocks.every(isHeading)
  let guard = 0
  while (queue.length > 0) {
    // Every pass places or splits something; the cap only guards against a layout that never settles.
    if (++guard > 2000) break
    const part = queue.shift() ?? []
    // A ### section with a picture gets a slide of its own: packed with another, its two columns
    // sit above a narrow column of unrelated text.
    if (!fresh() && parts.includes(part) && (part.some(isMedia) || blocks.some(isMedia))) {
      start()
      queue.unshift(part)
      continue
    }
    const tried = [...blocks, ...part]
    fill(current.body, tried)
    if (!overflows(current.slide)) {
      blocks = tried
      continue
    }
    if (!fresh()) {
      fill(current.body, blocks)
      // A slide still mostly empty takes the start of the next part rather than ending early.
      const pieces = part.length > 1 && current.body.offsetHeight < FILL_BEFORE_BREAK * current.slide.clientHeight ? piecesOf(part) : []
      if (pieces.length > 1) queue.unshift(...pieces)
      else {
        start()
        queue.unshift(part)
      }
      continue
    }
    if (part.length > 1) {
      const pieces = piecesOf(part)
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
