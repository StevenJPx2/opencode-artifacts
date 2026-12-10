// Images outside figures (plain Markdown images) get the same expanded view as diagrams: each is
// wrapped in a figure with the markup src/render/lightbox.ts gives zoomable figures. Runs before
// src/chrome/lightbox.ts picks them up.
let count = 0
for (const image of Array.from(document.querySelectorAll<HTMLImageElement>(".artifact img"))) {
  if (image.closest("a, button, figure")) continue
  count += 1
  const id = "image-" + count
  const anchor = document.createElement("a")
  anchor.id = id + "-at"
  anchor.className = "artifact-zoom-anchor"
  const figure = document.createElement("figure")
  figure.id = id
  figure.className = "artifact-image artifact-zoom"
  const open = document.createElement("a")
  open.className = "artifact-zoom-open"
  open.href = "#" + id
  open.setAttribute("aria-label", "Expand")
  const close = document.createElement("a")
  close.className = "artifact-zoom-close"
  close.href = "#" + id + "-at"
  close.setAttribute("aria-label", "Close")
  close.textContent = "[x] close"
  // An image in a sentence stays in the line.
  const inline = Array.from(image.parentElement?.childNodes ?? []).some((node) => node !== image && node.textContent?.trim())
  if (inline) figure.classList.add("is-inline")
  image.replaceWith(anchor, figure)
  for (const part of [open, close, image]) figure.appendChild(part)
}
