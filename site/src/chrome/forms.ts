import { createChoice, type ChoiceOption } from "./controls/choice.ts"
import { createColorField } from "./controls/color-field.ts"
import { createDateField } from "./controls/date-field.ts"
import { createNumberField } from "./controls/number-field.ts"
import { createSlider } from "./controls/slider.ts"

// Form elements written in the Markdown become the page's styled controls, so no page shows a
// browser's own dropdown, calendar, color picker, slider or number spinner. Text boxes,
// checkboxes and radios are styled in place by base.css. Pages never submit forms, so only what
// a control shows carries over: its options, value, bounds and whether it is disabled.

// The name a control had: its aria-label, or the text of the <label> around or pointing at it.
function labelOf(control: HTMLInputElement | HTMLSelectElement): string {
  const own = control.getAttribute("aria-label")
  if (own) return own
  const label = control.labels?.[0]
  if (!label) return control.name || control.type
  const copy = label.cloneNode(true) as HTMLElement
  for (const nested of copy.querySelectorAll("input, select, textarea")) nested.remove()
  return copy.textContent?.trim() || control.type
}

function optionsOf(select: HTMLSelectElement): ChoiceOption[] {
  return [...select.options].map((option) => ({
    value: option.value,
    label: option.label || option.text,
    group: option.parentElement instanceof HTMLOptGroupElement ? option.parentElement.label : undefined,
    disabled: option.disabled,
  }))
}

function upgradeSelect(select: HTMLSelectElement): HTMLElement {
  const picked = [...select.selectedOptions].map((option) => option.value)
  return createChoice({
    label: labelOf(select),
    placeholder: select.multiple ? "choose…" : "",
    options: optionsOf(select),
    multiple: select.multiple,
    value: picked,
    disabled: select.disabled,
  }).element
}

function upgradeInput(input: HTMLInputElement): HTMLElement | undefined {
  const label = labelOf(input)
  const bounds = { min: input.min, max: input.max, step: input.step, value: input.value, disabled: input.disabled }
  if (input.type === "date")
    return createDateField({
      label,
      placeholder: input.placeholder || "date",
      value: input.value,
      min: input.min,
      max: input.max,
      disabled: input.disabled,
    })
  if (input.type === "color") return createColorField({ label, value: input.value, disabled: input.disabled })
  if (input.type === "number") return createNumberField({ label, ...bounds })
  if (input.type === "range") return createSlider({ label, ...bounds })
  return undefined
}

for (const control of document.querySelectorAll("main.artifact select, main.artifact input")) {
  const replacement =
    control instanceof HTMLSelectElement ? upgradeSelect(control) : control instanceof HTMLInputElement ? upgradeInput(control) : undefined
  if (replacement) control.replaceWith(replacement)
}
