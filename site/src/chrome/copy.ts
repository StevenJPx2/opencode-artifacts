for (const button of Array.from(document.querySelectorAll<HTMLButtonElement>(".artifact-copy"))) {
  const code = button.parentElement?.querySelector("pre code")
  if (!code || !navigator.clipboard) continue
  button.hidden = false
  button.setAttribute("aria-live", "polite")
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(code.textContent ?? "")
      button.textContent = "copied"
      button.dataset.copied = ""
    } catch {
      button.textContent = "failed"
    }
    setTimeout(() => {
      button.textContent = "copy"
      delete button.dataset.copied
    }, 1500)
  })
}

// A wrap toggle beside copy: long lines wrap inside the block instead of scrolling sideways.
for (const block of Array.from(document.querySelectorAll<HTMLElement>(".artifact-code"))) {
  const copy = block.querySelector(":scope > .artifact-copy")
  if (!block.querySelector("pre")) continue
  const actions = document.createElement("div")
  actions.className = "artifact-code-actions"
  const wrap = document.createElement("button")
  wrap.type = "button"
  wrap.className = "artifact-wrap"
  wrap.textContent = "wrap"
  wrap.setAttribute("aria-pressed", "false")
  wrap.addEventListener("click", () => {
    const on = !block.hasAttribute("data-wrap")
    block.toggleAttribute("data-wrap", on)
    wrap.setAttribute("aria-pressed", String(on))
  })
  actions.appendChild(wrap)
  if (copy) actions.appendChild(copy)
  block.appendChild(actions)
}
