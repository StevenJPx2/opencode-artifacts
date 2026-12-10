import { add } from "./dom.ts"
import type { View } from "./types.ts"

// Markdown: the page's source, which the server puts in the page as JSON (pages here may not
// fetch, see src/security.ts), with copy and download. The rendered page stays in place, hidden,
// so switching back is instant.
function button(text: string, act: (control: HTMLButtonElement) => void): HTMLButtonElement {
  const control = document.createElement("button")
  control.type = "button"
  control.className = "artifact-zoom-button"
  control.textContent = text
  control.addEventListener("click", () => act(control))
  return control
}

export function markdownView(): View {
  return {
    enter(main) {
      const data = document.getElementById("artifact-source")?.textContent
      if (!data) return
      const text = JSON.parse(data) as string
      const root = document.createElement("div")
      root.className = "artifact-markdown"
      const bar = document.createElement("div")
      bar.className = "artifact-markdown-bar"
      const source = document.createElement("pre")
      source.className = "artifact-markdown-source"
      source.textContent = text
      add(
        bar,
        button("copy", (control) => {
          void navigator.clipboard.writeText(text).then(() => {
            control.textContent = "copied"
            setTimeout(() => (control.textContent = "copy"), 1500)
          })
        }),
        button("download", () => {
          const link = document.createElement("a")
          link.href = URL.createObjectURL(new Blob([text], { type: "text/markdown" }))
          link.download = (location.pathname.split("/").pop() || "page") + ".md"
          link.click()
          URL.revokeObjectURL(link.href)
        }),
      )
      add(root, bar, source)
      main.insertBefore(root, main.firstChild)
    },
    leave(main) {
      main.querySelector(".artifact-markdown")?.remove()
    },
  }
}
