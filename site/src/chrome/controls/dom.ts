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

type Popup = HTMLElement & { open: boolean }

// Every popup starts closed: hidden in the markup, so it never shows before its script runs
// (controls.css backs this up for any popup content).
export function popupContent(
  tag: "ui-select-content" | "ui-combobox-content" | "ui-date-picker-content" | "ui-popover-content",
  className: string,
): HTMLElement {
  const content = el(tag, className)
  content.hidden = true
  content.setAttribute("side-offset", "4")
  return content
}

// What every control with a popup shares: the popup lines up with the whole field (not the text box
// inside it), a click in the text box opens it, and it closes once the field scrolls out of sight,
// such as when a wide table scrolls sideways.
export function attachPopup(root: HTMLElement, field: HTMLElement, content: HTMLElement, input: HTMLInputElement[]): void {
  const popup = root as Popup
  ;(content as HTMLElement & { anchor: Element }).anchor = field
  for (const box of input) box.addEventListener("click", () => (popup.open = true))
  document.addEventListener(
    "scroll",
    () => {
      if (popup.open && !inSight(field)) popup.open = false
    },
    { capture: true, passive: true },
  )
}

function inSight(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect()
  let [left, top, right, bottom] = [0, 0, innerWidth, innerHeight]
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    const style = getComputedStyle(parent)
    if (style.overflowX === "visible" && style.overflowY === "visible") continue
    const box = parent.getBoundingClientRect()
    ;[left, top, right, bottom] = [
      Math.max(left, box.left),
      Math.max(top, box.top),
      Math.min(right, box.right),
      Math.min(bottom, box.bottom),
    ]
  }
  return rect.right > left && rect.left < right && rect.bottom > top && rect.top < bottom
}

// Writes each option's count. An option no row has under the other filters is hidden and can't be
// picked, unless it is already picked, so the reader can still take it back.
export function showCounts(items: ReadonlyMap<string, HTMLElement>, counts: ReadonlyMap<string, number>): void {
  for (const [value, count] of items) {
    const n = counts.get(value) ?? 0
    count.textContent = String(n)
    const item = count.parentElement
    if (!item) continue
    const gone = n === 0 && !item.hasAttribute("data-selected")
    item.toggleAttribute("data-empty", gone)
    item.toggleAttribute("disabled", gone)
  }
}
