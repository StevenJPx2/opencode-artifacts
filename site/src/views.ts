// Ways to present one artifact. Every view shows the same rendered body; the server marks the
// requested one on <html data-view> (from ?view=) so the page paints in it, and the page script
// (src/chrome/views/) switches between them without a reload.
export const VIEWS = {
  reading: { label: "Reading" },
  slides: { label: "Slides" },
} as const

export type ViewName = keyof typeof VIEWS
export const VIEW_NAMES = Object.keys(VIEWS) as ViewName[]
export const DEFAULT_VIEW: ViewName = "reading"

export function viewOf(value: string | null | undefined): ViewName {
  return VIEW_NAMES.find((name) => name === value) ?? DEFAULT_VIEW
}
