// Small DOM builders for the table controls. appendChild rather than append: Bun's HTMLRewriter
// types also declare a global Element whose append takes strings and responses.

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.className = className
  node.textContent = text
  return node
}

export function appendAll(parent: Node, ...children: Node[]): void {
  for (const child of children) parent.appendChild(child)
}

export function button(className: string, text: string, onClick: () => void): HTMLButtonElement {
  const node = el("button", className, text)
  node.type = "button"
  node.addEventListener("click", onClick)
  return node
}

export function searchInput(label: string, placeholder: string, onInput: (value: string) => void): HTMLInputElement {
  const input = el("input", "artifact-grid-filter")
  input.type = "search"
  input.placeholder = placeholder
  input.setAttribute("aria-label", label)
  input.addEventListener("input", () => onInput(input.value))
  return input
}
