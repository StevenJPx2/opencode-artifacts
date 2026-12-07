import { createCombobox } from "./combobox.ts"
import { createSelect } from "./select.ts"

// Picking from a list. Up to SELECT_MAX options it is a dropdown (select.ts); beyond that a
// combobox (combobox.ts), where typing narrows the list. Both share this contract and the
// .artifact-choice-* styles for the popup.
const SELECT_MAX = 8

export type ChoiceOption = { value: string; label: string; group?: string | undefined; disabled?: boolean | undefined }

export type ChoiceConfig = {
  label: string
  options: readonly ChoiceOption[]
  placeholder: string
  multiple?: boolean
  value?: readonly string[]
  disabled?: boolean
  onChange?: (value: string[]) => void
}

export type Choice = {
  element: HTMLElement
  // Shows a number beside each option, such as how many rows have it.
  setCounts(counts: ReadonlyMap<string, number>): void
}

export function createChoice(config: ChoiceConfig): Choice {
  return config.options.length > SELECT_MAX ? createCombobox(config) : createSelect(config)
}
