const links = Array.from(document.querySelectorAll<HTMLAnchorElement>(".artifact-rail a, .artifact-sheet a"))
const sheet = document.querySelector<HTMLDetailsElement>(".artifact-sheet")
const targets = [...new Set(links.map((link) => decodeURIComponent(link.hash.slice(1))))]
  .map((id) => document.getElementById(id))
  .filter((element): element is HTMLElement => element !== null)

function mark(id: string): void {
  for (const link of links) {
    if (decodeURIComponent(link.hash.slice(1)) === id) link.setAttribute("aria-current", "location")
    else link.removeAttribute("aria-current")
  }
}

// The current section is the last heading that has scrolled past the top bar.
function update(): void {
  let current = targets[0]
  for (const target of targets) {
    if (target.getBoundingClientRect().top <= 80) current = target
    else break
  }
  if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) current = targets.at(-1)
  if (current) mark(current.id)
}

if (targets.length > 0) {
  const observer = new IntersectionObserver(update, { rootMargin: "-80px 0px 0px 0px", threshold: [0, 1] })
  for (const target of targets) observer.observe(target)
  addEventListener("scroll", update, { passive: true })
  update()
}

for (const link of links) link.addEventListener("click", () => sheet?.removeAttribute("open"))
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") sheet?.removeAttribute("open")
})
