// Any image in the page opens larger in a dialog on click or tap; a click anywhere or Escape closes it.
const images = Array.from(document.querySelectorAll<HTMLImageElement>(".artifact img")).filter(
  (image) => !image.closest("a, button, .artifact-zoom"),
)
if (images.length > 0) {
  const dialog = document.createElement("dialog")
  dialog.className = "artifact-image-view"
  dialog.setAttribute("aria-label", "Image")
  const large = document.createElement("img")
  dialog.appendChild(large)
  document.body.appendChild(dialog)
  dialog.addEventListener("click", () => dialog.close())
  dialog.addEventListener("close", () => {
    document.documentElement.style.overflow = ""
  })
  for (const image of images) {
    image.classList.add("artifact-image-open")
    image.tabIndex = 0
    image.setAttribute("role", "button")
    const open = (): void => {
      large.src = image.currentSrc || image.src
      large.alt = image.alt
      document.documentElement.style.overflow = "hidden"
      dialog.showModal()
    }
    image.addEventListener("click", open)
    image.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return
      event.preventDefault()
      open()
    })
  }
}
