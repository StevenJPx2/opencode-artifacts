import "@ui-sdk/web/slider"
import { appendAll, el } from "./dom.ts"

// A styled slider: a thin track, a filled part up to the thumb, and the value beside it.

export type SliderConfig = { label: string; value?: string; min?: string; max?: string; step?: string; disabled?: boolean }

export function createSlider(config: SliderConfig): HTMLElement {
  const root = el("ui-slider", "artifact-slider")
  for (const name of ["min", "max", "step"] as const) if (config[name]) root.setAttribute(name, config[name] ?? "")
  if (config.value) root.setAttribute("default-value", config.value)
  if (config.disabled) root.setAttribute("disabled", "")
  const control = el("ui-slider-control", "artifact-slider-control")
  const track = el("ui-slider-track", "artifact-slider-track")
  const thumb = el("ui-slider-thumb", "artifact-slider-thumb")
  thumb.setAttribute("aria-label", config.label)
  appendAll(track, el("ui-slider-indicator", "artifact-slider-fill"), thumb)
  control.appendChild(track)
  appendAll(root, control, el("ui-slider-value", "artifact-slider-value"))
  return root
}

export type RangeSliderConfig = { label: string; min: number; max: number; step: number; onChange: (range: [number, number]) => void }

// A two-thumb slider for a min–max range across the values a column has, the range written beside it.
export function createRangeSlider(config: RangeSliderConfig): HTMLElement {
  const root = el("ui-slider", "artifact-slider artifact-range-slider")
  root.setAttribute("min", String(config.min))
  root.setAttribute("max", String(config.max))
  root.setAttribute("step", String(config.step))
  root.setAttribute("default-value", config.min + "/" + config.max)
  const control = el("ui-slider-control", "artifact-slider-control")
  const track = el("ui-slider-track", "artifact-slider-track")
  track.appendChild(el("ui-slider-indicator", "artifact-slider-fill"))
  for (const [index, end] of ["Minimum", "Maximum"].entries()) {
    const thumb = el("ui-slider-thumb", "artifact-slider-thumb")
    thumb.setAttribute("index", String(index))
    thumb.setAttribute("aria-label", end + " " + config.label)
    track.appendChild(thumb)
  }
  control.appendChild(track)
  appendAll(root, control, el("ui-slider-value", "artifact-slider-value"))
  root.addEventListener("valuechange", (event) => {
    const value = (event as CustomEvent<{ value: number[] }>).detail.value
    config.onChange([value[0] ?? config.min, value[1] ?? config.max])
  })
  return root
}
