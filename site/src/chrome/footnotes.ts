import "@ui-sdk/web/hover-card"
import { appendAll, el } from "./controls/dom.ts"

// Resting on a footnote mark shows the footnote in a card beside it; the link still jumps to the
// note at the bottom, so touch readers lose nothing.
for (const link of document.querySelectorAll<HTMLAnchorElement>("main.artifact a[data-footnote-ref]")) {
  const note = document.getElementById(decodeURIComponent(link.hash.slice(1)))
  if (!note) continue
  const content = el("ui-hover-card-content", "artifact-footnote-card")
  content.hidden = true
  content.setAttribute("side-offset", "6")
  appendAll(content, ...note.cloneNode(true).childNodes)
  for (const back of content.querySelectorAll("[data-footnote-backref]")) back.remove()
  for (const element of content.querySelectorAll("[id]")) element.removeAttribute("id")
  const card = el("ui-hover-card", "")
  card.setAttribute("delay", "200")
  card.setAttribute("close-delay", "150")
  const trigger = el("ui-hover-card-trigger", "")
  link.replaceWith(card)
  trigger.appendChild(link)
  card.appendChild(trigger)
  card.appendChild(content)
}
