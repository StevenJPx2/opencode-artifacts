// Images written side by side (src/render/gallery.ts) show one at a time: the row swipes and snaps
// on touch, and ‹ › buttons with a count step through it.
for (const carousel of Array.from(document.querySelectorAll<HTMLElement>(".artifact-carousel"))) {
  const figures = Array.from(carousel.querySelectorAll<HTMLElement>(":scope > figure"))
  for (const figure of figures) {
    const slide = document.createElement("div")
    slide.className = "artifact-carousel-slide"
    const anchor = figure.previousElementSibling
    figure.replaceWith(slide)
    if (anchor?.classList.contains("artifact-zoom-anchor")) slide.appendChild(anchor)
    slide.appendChild(figure)
  }
  const nav = document.createElement("div")
  nav.className = "artifact-carousel-nav"
  const button = (label: string, text: string): HTMLButtonElement => {
    const element = document.createElement("button")
    element.type = "button"
    element.className = "artifact-zoom-button"
    element.setAttribute("aria-label", label)
    element.textContent = text
    return element
  }
  const previous = button("Previous image", "‹")
  const count = document.createElement("span")
  count.className = "artifact-carousel-count"
  count.setAttribute("aria-live", "polite")
  const next = button("Next image", "›")
  for (const part of [previous, count, next]) nav.appendChild(part)
  carousel.insertAdjacentElement("afterend", nav)
  const index = (): number => Math.round(carousel.scrollLeft / Math.max(1, carousel.clientWidth))
  const update = (): void => {
    const current = index()
    count.textContent = current + 1 + " / " + figures.length
    previous.disabled = current === 0
    next.disabled = current === figures.length - 1
  }
  const go = (step: number): void => {
    carousel.scrollTo({ left: (index() + step) * carousel.clientWidth, behavior: "smooth" })
  }
  previous.addEventListener("click", () => go(-1))
  next.addEventListener("click", () => go(1))
  carousel.addEventListener("scroll", update, { passive: true })
  update()
}
