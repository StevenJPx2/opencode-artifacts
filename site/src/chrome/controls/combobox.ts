import "@ui-sdk/web/combobox"
import type { Choice, ChoiceConfig, ChoiceOption } from "./choice.ts"
import { appendAll, attachPopup, el, showCounts } from "./dom.ts"

// A styled combobox for a long list: type to narrow it, pick with a click or Enter. With multiple,
// picks show as chips in the field, each with a remove button. The popup shares the dropdown's
// styles and height limit.

function item(option: ChoiceOption): { element: HTMLElement; count: HTMLElement } {
  const element = el("ui-combobox-item", "artifact-choice-item")
  element.setAttribute("value", option.value)
  element.setAttribute("label", option.label)
  if (option.disabled) element.setAttribute("disabled", "")
  const count = el("span", "artifact-choice-count")
  appendAll(
    element,
    el("ui-combobox-item-indicator", "artifact-choice-check", "✓"),
    el("span", "artifact-choice-text", option.label),
    count,
  )
  return { element, count }
}

function list(options: readonly ChoiceOption[]): { element: HTMLElement; counts: Map<string, HTMLElement> } {
  const element = el("ui-combobox-list", "artifact-choice-list")
  const counts = new Map<string, HTMLElement>()
  let group: HTMLElement | undefined
  options.forEach((option, index) => {
    if (option.group !== undefined && option.group !== options[index - 1]?.group) {
      group = el("ui-combobox-group", "")
      group.appendChild(el("ui-combobox-group-label", "artifact-choice-group", option.group))
      element.appendChild(group)
    } else if (option.group === undefined) group = undefined
    const built = item(option)
    ;(group ?? element).appendChild(built.element)
    counts.set(option.value, built.count)
  })
  return { element, counts }
}

// The chips' template: the combobox copies it for each picked value.
function chipTemplate(): HTMLTemplateElement {
  const template = document.createElement("template")
  const chip = el("ui-combobox-chip", "artifact-combobox-chip")
  const remove = el("ui-combobox-chip-remove", "")
  const button = el("button", "artifact-combobox-chip-remove", "×")
  button.type = "button"
  remove.appendChild(button)
  chip.appendChild(remove)
  template.content.appendChild(chip)
  return template
}

export function createCombobox(config: ChoiceConfig): Choice {
  const root = el("ui-combobox", "artifact-combobox") as HTMLElement & { itemToLabel: (value: string) => string }
  if (config.multiple) root.setAttribute("multiple", "")
  if (config.disabled) root.setAttribute("disabled", "")
  if (config.value?.length) root.setAttribute("default-value", config.value.join(", "))
  root.itemToLabel = (value) => config.options.find((option) => option.value === value)?.label ?? value

  const input = el("input", "artifact-combobox-input")
  input.placeholder = config.placeholder
  input.setAttribute("aria-label", config.label)
  const inputPart = el("ui-combobox-input", "")
  inputPart.appendChild(input)
  const field = el("div", "artifact-combobox-field")
  if (config.multiple) {
    const chips = el("ui-combobox-chips", "artifact-combobox-chips")
    chips.appendChild(inputPart)
    field.appendChild(chips)
  } else field.appendChild(inputPart)
  const trigger = el("ui-combobox-trigger", "")
  const open = el("button", "artifact-combobox-open", "▾")
  open.type = "button"
  open.setAttribute("aria-label", "Show " + config.label)
  trigger.appendChild(open)
  field.appendChild(trigger)

  const content = el("ui-combobox-content", "artifact-choice-menu")
  content.hidden = true
  content.setAttribute("side-offset", "4")
  const built = list(config.options)
  appendAll(content, el("ui-combobox-empty", "artifact-choice-empty", "no matches"), built.element)
  appendAll(root, field, content)
  if (config.multiple) root.appendChild(chipTemplate())
  attachPopup(root, field, content, [input])

  root.addEventListener("valuechange", (event) => {
    const value = (event as CustomEvent<{ value: string | string[] | null }>).detail.value
    input.placeholder = Array.isArray(value) && value.length > 0 ? "" : config.placeholder
    config.onChange?.(value === null ? [] : Array.isArray(value) ? value : [value])
  })
  const setCounts = (counts: ReadonlyMap<string, number>) => {
    showCounts(built.counts, counts)
  }
  return { element: root, setCounts }
}
