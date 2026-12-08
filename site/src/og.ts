import type { ArtifactDates } from "./artifacts.ts"
import type { Family } from "./render/theme.ts"

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " }

function decode(entity: string): string | undefined {
  if (entity.startsWith("#x")) return String.fromCodePoint(Number.parseInt(entity.slice(2), 16))
  if (entity.startsWith("#")) return String.fromCodePoint(Number.parseInt(entity.slice(1), 10))
  return ENTITIES[entity]
}

function clamp(text: string, length: number): string {
  return text.length <= length ? text : text.slice(0, length - 1).replace(/\s+\S*$/, "") + "…"
}

// The first paragraph of a rendered page, as plain text short enough for a link preview.
export function describeBody(body: string): string {
  const paragraph = /<p>([\s\S]*?)<\/p>/.exec(body)?.[1] ?? ""
  const text = paragraph
    .replace(/<[^>]*>/g, "")
    .replace(/&(#?\w+);/g, (whole, name: string) => decode(name) ?? whole)
    .replace(/\s+/g, " ")
    .trim()
  return clamp(text, 160)
}

// Preview cards are drawn in each palette's dark colors, as the pages open by default.
const COLORS: Record<Family, { bg: string; surface: string; border: string; fg: string; strong: string; muted: string; accent: string }> = {
  gruvbox: { bg: "#282828", surface: "#3c3836", border: "#665c54", fg: "#ebdbb2", strong: "#fbf1c7", muted: "#a89984", accent: "#b8bb26" },
  catppuccin: {
    bg: "#1e1e2e",
    surface: "#313244",
    border: "#585b70",
    fg: "#cdd6f4",
    strong: "#ffffff",
    muted: "#a6adc8",
    accent: "#a6e3a1",
  },
  "tokyo-night": {
    bg: "#1a1b26",
    surface: "#24283b",
    border: "#414868",
    fg: "#a9b1d6",
    strong: "#c0caf5",
    muted: "#565f89",
    accent: "#9ece6a",
  },
}

export function themeColor(family: Family): string {
  return COLORS[family].bg
}

function escape(text: string): string {
  return text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`)
}

function day(time: number): string {
  return new Date(time).toISOString().slice(0, 10)
}

// The 1200×630 card a shared link shows: the page's title and opening line on a top bar like the page's own.
export function cardHtml(family: Family, title: string, description: string, dates: ArtifactDates | undefined, host: string): string {
  const c = COLORS[family]
  const stamp = dates ? (dates.updated > dates.published ? "updated " + day(dates.updated) : "published " + day(dates.published)) : ""
  return `<div style="display:flex;flex-direction:column;width:1200px;height:630px;background:${c.bg};font-family:'JetBrains Mono';color:${c.fg}">
  <div style="display:flex;justify-content:space-between;align-items:center;padding:28px 56px;background:${c.surface};border-bottom:2px solid ${c.border};font-size:26px">
    <div style="display:flex;color:${c.strong}">${escape(host)}</div>
    <div style="display:flex;color:${c.muted}">${escape(stamp)}</div>
  </div>
  <div style="display:flex;flex-direction:column;flex:1;padding:64px 56px;justify-content:center">
    <div style="display:flex;color:${c.accent};font-size:68px;font-weight:700;line-height:1.15">${escape(clamp(title, 70))}</div>
    <div style="display:flex;margin-top:32px;font-size:32px;line-height:1.4;color:${c.fg}">${escape(clamp(description, 130))}</div>
  </div>
  <div style="display:flex;height:12px;background:${c.accent}"></div>
</div>`
}
