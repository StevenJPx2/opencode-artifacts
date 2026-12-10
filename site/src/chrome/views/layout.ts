import { add } from "./dom.ts"

// Lays a section of the page out as one or more slides (src/chrome/views/slides.ts).
// - Sections start at each ## heading or --- line; what comes before the first ## is the cover.
// - A section's opening and each of its ### parts are a slide each; later slides repeat the
//   section's title with "(2/3)". Splits never depend on the screen: a tall slide scrolls.
// - A slide of a sentence or two is centred in larger type.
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

// A paragraph or two of plain words, no pictures, lists or code.
const SHORT_CHARACTERS = 320
function isShort(part: Element[]): boolean {
  const text = part.filter((block) => !isHeading(block))
  return (
    text.length > 0 &&
    text.length <= 2 &&
    text.every((block) => /^(P|BLOCKQUOTE)$/.test(block.tagName) && !block.querySelector("img, svg")) &&
    text.reduce((sum, block) => sum + (block.textContent?.length ?? 0), 0) <= SHORT_CHARACTERS
  )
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
const SPLITS = ["minmax(0, 2fr) minmax(0, 3fr)", "minmax(0, 1fr) minmax(0, 1fr)", "minmax(0, 3fr) minmax(0, 2fr)"]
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
  // A slide that scrolls anyway keeps the page's order: a picture beside a long text would sit
  // far from the words about it.
  if (best.text > slide.clientHeight) {
    columns.remove()
    body.classList.remove("is-split")
    for (const block of rest) body.appendChild(block)
    return
  }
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
// Splits follow the writing, never the screen size: the section's opening and each ### part are
// a slide each, and a part too tall for the screen scrolls inside its slide.
export function layOut(deck: HTMLElement, section: Element[], cover: boolean): HTMLElement[] {
  const title = section[0]?.tagName === "H2" ? section[0] : undefined
  const parts = chunks(section)
  // An opening that is only the title joins the first part.
  if (parts.length > 1 && parts[0]?.every(isHeading)) parts.splice(0, 2, [...(parts[0] ?? []), ...(parts[1] ?? [])])
  const slides = parts.map((part, index) => {
    const { slide, body } = makeSlide()
    deck.appendChild(slide)
    fill(body, index > 0 && title ? [continued(title), ...part] : part)
    if (!cover && isShort(part)) slide.classList.add("is-short")
    return { slide }
  })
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
