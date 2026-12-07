// Opens and closes the full-screen view of diagrams and images. Opening adds a history entry, so
// the browser's back button closes it too; Escape and the close button go back to the page.
const root = document.documentElement
const figures = Array.from(document.querySelectorAll<HTMLElement>(".artifact-zoom"))

if (figures.length > 0) {
  root.dataset.zoomScript = ""
  let open: HTMLElement | undefined

  const show = (figure: HTMLElement | undefined): void => {
    open?.classList.remove("is-open")
    open = figure
    figure?.classList.add("is-open")
    root.style.overflow = figure ? "hidden" : ""
    if (figure) figure.querySelector<HTMLElement>(".artifact-zoom-close")?.focus({ preventScroll: true })
  }
  const fromHash = (): HTMLElement | undefined => figures.find((figure) => "#" + figure.id === decodeURIComponent(location.hash))

  const close = (): void => {
    const figure = open
    if (!figure) return
    if (history.state?.zoom === figure.id) history.back()
    else {
      history.replaceState(null, "", location.pathname + location.search)
      show(undefined)
    }
    figure.querySelector<HTMLElement>(".artifact-zoom-open")?.focus({ preventScroll: true })
  }

  for (const figure of figures) {
    figure.querySelector(".artifact-zoom-open")?.addEventListener("click", (event) => {
      event.preventDefault()
      history.pushState({ zoom: figure.id }, "", "#" + figure.id)
      show(figure)
    })
    figure.querySelector(".artifact-zoom-close")?.addEventListener("click", (event) => {
      event.preventDefault()
      close()
    })
  }
  addEventListener("popstate", () => show(fromHash()))
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && open) {
      event.preventDefault()
      close()
    }
  })
  // A link to a diagram (url#mermaid1) opens it.
  show(fromHash())
}
