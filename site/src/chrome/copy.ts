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
