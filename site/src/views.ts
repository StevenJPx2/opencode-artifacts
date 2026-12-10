// Ways to present one artifact. Every view shows the same rendered body; the server marks the
// requested one on <html data-view> (from ?view=) so the page paints in it, and the page script
// (src/chrome/views/) switches between them without a reload.
export const VIEWS = {
  reading: { label: "Reading", caption: "The page as written" },
  slides: { label: "Slides", caption: "One screen at a time" },
  outline: { label: "Outline", caption: "Headings first, open what you need" },
  print: { label: "Print", caption: "Plain pages for paper or PDF" },
} as const

export type ViewName = keyof typeof VIEWS
export const VIEW_NAMES = Object.keys(VIEWS) as ViewName[]
export const DEFAULT_VIEW: ViewName = "reading"

export function viewOf(value: string | null | undefined): ViewName {
  return VIEW_NAMES.find((name) => name === value) ?? DEFAULT_VIEW
}

export function isViewName(value: unknown): value is ViewName {
  return typeof value === "string" && (VIEW_NAMES as string[]).includes(value)
}
