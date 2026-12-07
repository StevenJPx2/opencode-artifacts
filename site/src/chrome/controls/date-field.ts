import "@ui-sdk/web/date-picker"
import { appendAll, attachPopup, el } from "./dom.ts"

// A styled date field: type a date in the reader's format or pick one from the calendar popup.
// Its value is an ISO date ("2026-11-03") or empty.

export type DateFieldConfig = {
  label: string
  placeholder: string
  value?: string | undefined
  min?: string | undefined
  max?: string | undefined
  disabled?: boolean
  onChange?: (value: string) => void
}

function iconButton(text: string, label: string): HTMLButtonElement {
  const button = el("button", "artifact-icon-button", text)
  button.type = "button"
  button.setAttribute("aria-label", label)
  return button
}

// The calendar: month heading between previous and next, weekday names, then the weeks.
function calendar(): HTMLElement[] {
  const header = el("div", "artifact-calendar-header")
  const previous = el("ui-calendar-previous", "")
  previous.appendChild(iconButton("‹", "Previous month"))
  const next = el("ui-calendar-next", "")
  next.appendChild(iconButton("›", "Next month"))
  appendAll(header, previous, el("ui-calendar-heading", "artifact-calendar-heading"), next)
  const grid = el("ui-calendar-grid", "artifact-calendar-grid")
  for (const [part, cell] of [
    ["ui-calendar-weekdays", "ui-calendar-weekday"],
    ["ui-calendar-weeks", "ui-calendar-day"],
  ] as const) {
    const row = el(part, "")
    const template = document.createElement("template")
    template.content.appendChild(document.createElement(cell))
    row.appendChild(template)
    grid.appendChild(row)
  }
  return [header, grid]
}

export function createDateField(config: DateFieldConfig): HTMLElement {
  const root = el("ui-date-picker", "artifact-date")
  for (const [name, value] of [
    ["default-value", config.value],
    ["min", config.min],
    ["max", config.max],
  ] as const) {
    if (value) root.setAttribute(name, value)
  }
  if (config.disabled) root.setAttribute("disabled", "")
  root.setAttribute("fixed-weeks", "")
  const field = el("div", "artifact-date-field")
  const input = el("input", "artifact-date-input")
  input.placeholder = config.placeholder
  input.setAttribute("aria-label", config.label)
  const inputPart = el("ui-date-picker-input", "")
  inputPart.appendChild(input)
  const trigger = el("ui-date-picker-trigger", "")
  trigger.appendChild(iconButton("▦", "Choose " + config.label))
  appendAll(field, inputPart, trigger)
  const content = el("ui-date-picker-content", "artifact-date-menu")
  content.hidden = true
  content.setAttribute("side-offset", "4")
  appendAll(content, ...calendar())
  appendAll(root, field, content)
  attachPopup(root, field, content, [input])
  root.addEventListener("valuechange", (event) => {
    const value = (event as CustomEvent<{ value: string | null }>).detail.value
    config.onChange?.(value ?? "")
  })
  return root
}

export type DateRangeConfig = { label: string; onChange: (range: [string, string]) => void }

// A typed date as ISO, or "" when it isn't one. The picker's own value waits for both ends, but a
// filter works from either end alone, so the range field reads each end's text itself.
function isoOf(text: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(text.trim())) return text.trim()
  const time = Date.parse(text.trim())
  if (!text.trim() || Number.isNaN(time)) return ""
  const date = new Date(time)
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, "0")).join("-")
}

// One field for a from–to range: two text boxes and a calendar where the first click picks the
// start and the second the end.
export function createDateRange(config: DateRangeConfig): HTMLElement {
  const root = el("ui-date-picker", "artifact-date artifact-date-range")
  root.setAttribute("mode", "range")
  root.setAttribute("fixed-weeks", "")
  const field = el("div", "artifact-date-field")
  const inputs = (["from", "to"] as const).map((end) => {
    const input = el("input", "artifact-date-input")
    input.placeholder = end
    input.setAttribute("aria-label", config.label + " " + end)
    const part = el("ui-date-picker-input", "")
    if (end === "to") part.setAttribute("end", "")
    part.appendChild(input)
    return { input, part }
  })
  const trigger = el("ui-date-picker-trigger", "")
  trigger.appendChild(iconButton("▦", "Choose " + config.label + " range"))
  appendAll(field, inputs[0]!.part, el("span", "artifact-date-dash", "–"), inputs[1]!.part, trigger)
  const content = el("ui-date-picker-content", "artifact-date-menu")
  content.hidden = true
  content.setAttribute("side-offset", "4")
  appendAll(content, ...calendar())
  appendAll(root, field, content)
  attachPopup(
    root,
    field,
    content,
    inputs.map(({ input }) => input),
  )
  let last = ""
  const sync = () => {
    const range: [string, string] = [isoOf(inputs[0]!.input.value), isoOf(inputs[1]!.input.value)]
    if (range.join() === last) return
    last = range.join()
    config.onChange(range)
  }
  // Read once the picker has written the picked or typed dates into the boxes.
  const later = () => setTimeout(sync)
  for (const type of ["valuechange", "openchange", "change", "input", "focusout"]) root.addEventListener(type, later)
  return root
}
