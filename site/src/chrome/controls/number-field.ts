import "@ui-sdk/web/number-input"
import { appendAll, el } from "./dom.ts"

// A styled number field with − and + buttons that repeat while held.

export type NumberFieldConfig = { label: string; value?: string; min?: string; max?: string; step?: string; disabled?: boolean }

function stepButton(part: string, text: string, label: string): HTMLElement {
  const wrapper = el(part as "div", "")
  const button = el("button", "artifact-icon-button", text)
  button.type = "button"
  button.setAttribute("aria-label", label)
  wrapper.appendChild(button)
  return wrapper
}

export function createNumberField(config: NumberFieldConfig): HTMLElement {
  const root = el("ui-number-input", "artifact-number")
  for (const name of ["min", "max", "step"] as const) if (config[name]) root.setAttribute(name, config[name] ?? "")
  if (config.value) root.setAttribute("default-value", config.value)
  if (config.disabled) root.setAttribute("disabled", "")
  const group = el("ui-number-input-group", "artifact-number-field")
  const input = el("input", "artifact-number-input")
  input.setAttribute("aria-label", config.label)
  const control = el("ui-number-input-control", "")
  control.appendChild(input)
  appendAll(
    group,
    stepButton("ui-number-input-decrement", "−", "Decrease"),
    control,
    stepButton("ui-number-input-increment", "+", "Increase"),
  )
  root.appendChild(group)
  return root
}
