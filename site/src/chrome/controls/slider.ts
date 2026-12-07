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
