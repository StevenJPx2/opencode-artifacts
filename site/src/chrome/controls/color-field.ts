import "@ui-sdk/web/color-picker"
import "@ui-sdk/web/popover"
import { appendAll, el, popupContent } from "./dom.ts"

// A styled color field: a swatch that opens a picker (an area for saturation and brightness, a hue
// slider and a hex box) in a popup.

export type ColorFieldConfig = { label: string; value: string; disabled?: boolean }

function slot(tag: string, className: string, inner: string): HTMLElement {
  const element = el(tag as "div", className)
  element.appendChild(el(inner as "div", className + "-thumb"))
  return element
}

export function createColorField(config: ColorFieldConfig): HTMLElement {
  const root = el("ui-color-picker", "artifact-color")
  root.setAttribute("aria-label", config.label)
  root.setAttribute("default-value", config.value)
  if (config.disabled) root.setAttribute("disabled", "")
  const popover = el("ui-popover", "")
  const trigger = el("ui-popover-trigger", "")
  const button = el("button", "artifact-color-button")
  button.type = "button"
  button.setAttribute("aria-label", config.label)
  if (config.disabled) button.disabled = true
  const shown = el("span", "artifact-color-value", config.value)
  appendAll(button, el("ui-color-picker-swatch", "artifact-color-swatch"), shown)
  trigger.appendChild(button)
  const content = popupContent("ui-popover-content", "artifact-color-menu")
  const hue = slot("ui-color-picker-slider", "artifact-color-hue", "ui-color-picker-slider-thumb")
  hue.setAttribute("channel", "hue")
  const hex = el("input", "artifact-color-hex")
  hex.setAttribute("aria-label", config.label + " hex")
  const hexPart = el("ui-color-picker-input", "")
  hexPart.appendChild(hex)
  appendAll(content, slot("ui-color-picker-area", "artifact-color-area", "ui-color-picker-area-thumb"), hue, hexPart)
  appendAll(popover, trigger, content)
  root.appendChild(popover)
  root.addEventListener("valuechange", (event) => {
    shown.textContent = String((event as CustomEvent<{ value: string }>).detail.value)
  })
  return root
}
