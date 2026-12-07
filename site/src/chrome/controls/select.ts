import "@ui-sdk/web/select"
import { appendAll, el } from "./dom.ts"

// A styled dropdown for a short list: a trigger and a popup list (src/styles/controls.css) that
// never grows taller than the space it has. Longer lists use the combobox (choice.ts picks).
// Values are strings; with multiple, several can be picked and the list stays open while picking.
const SUMMARY_LABELS = 2

import type { Choice, ChoiceConfig, ChoiceOption } from "./choice.ts"

function summary(picked: readonly string[], options: readonly ChoiceOption[], placeholder: string): string {
  const labels = picked.map((value) => options.find((option) => option.value === value)?.label ?? value)
  if (labels.length === 0) return placeholder
  return labels.length > SUMMARY_LABELS ? labels[0] + " +" + (labels.length - 1) : labels.join(", ")
}

function item(option: ChoiceOption): { element: HTMLElement; count: HTMLElement } {
  const element = el("ui-select-item", "artifact-choice-item")
  element.setAttribute("value", option.value)
  element.setAttribute("label", option.label)
  if (option.disabled) element.setAttribute("disabled", "")
  const count = el("span", "artifact-choice-count")
  appendAll(element, el("ui-select-item-indicator", "artifact-choice-check", "✓"), el("span", "artifact-choice-text", option.label), count)
  return { element, count }
}

// Options keep their order; consecutive options with the same group share a heading.
function list(options: readonly ChoiceOption[]): { element: HTMLElement; counts: Map<string, HTMLElement> } {
  const element = el("ui-select-list", "artifact-choice-list")
  const counts = new Map<string, HTMLElement>()
  let group: HTMLElement | undefined
  options.forEach((option, index) => {
    if (option.group !== undefined && option.group !== options[index - 1]?.group) {
      group = el("ui-select-group", "")
      group.appendChild(el("ui-select-group-label", "artifact-choice-group", option.group))
      element.appendChild(group)
    } else if (option.group === undefined) group = undefined
    const built = item(option)
    ;(group ?? element).appendChild(built.element)
    counts.set(option.value, built.count)
  })
  return { element, counts }
}

export function createSelect(config: ChoiceConfig): Choice {
  const root = el("ui-select", "artifact-select")
  if (config.multiple) root.setAttribute("multiple", "")
  if (config.disabled) root.setAttribute("disabled", "")
  if (config.value?.length) root.setAttribute("default-value", config.value.join(", "))
  const trigger = el("button", "artifact-select-trigger")
  trigger.type = "button"
  trigger.setAttribute("aria-label", config.label)
  const shown = el("span", "artifact-select-summary", summary(config.value ?? [], config.options, config.placeholder))
  appendAll(trigger, shown, el("span", "artifact-select-arrow", "▾"))
  const triggerPart = el("ui-select-trigger", "")
  triggerPart.appendChild(trigger)

  const content = el("ui-select-content", "artifact-choice-menu")
  content.setAttribute("side-offset", "4")
  const built = list(config.options)
  content.appendChild(built.element)
  appendAll(root, triggerPart, content)

  root.addEventListener("valuechange", (event) => {
    const value = (event as CustomEvent<{ value: string | string[] | null }>).detail.value
    const picked = value === null ? [] : Array.isArray(value) ? value : [value]
    shown.textContent = summary(picked, config.options, config.placeholder)
    trigger.toggleAttribute("data-placeholder", picked.length === 0)
    config.onChange?.(picked)
  })
  trigger.toggleAttribute("data-placeholder", !config.value?.length)

  const setCounts = (counts: ReadonlyMap<string, number>) => {
    for (const [value, element] of built.counts) element.textContent = String(counts.get(value) ?? 0)
  }
  return { element: root, setCounts }
}
