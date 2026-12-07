import { readFileSync } from "node:fs"
import { extname } from "node:path"
import { THEME_NAMES, type ThemeName } from "../site/src/render/theme.ts"

export const DEFAULT_TTL_MINUTES = 240
const MIN_TTL_MINUTES = 1

export type ArtifactContent = { file?: string | undefined; markdown?: string | undefined; theme?: ThemeName | undefined }

export const contentProps = {
  file: { type: "string", description: "Path to a .md file" },
  markdown: { type: "string" },
  theme: { type: "string", enum: THEME_NAMES },
} as const

// New content wins; with neither, the prior Markdown (on edit) carries over.
export function chooseMarkdown(content: ArtifactContent, prior?: string): string {
  if (content.file !== undefined && content.markdown !== undefined) throw new Error("provide either file or markdown, not both")
  if (content.file !== undefined) {
    if (extname(content.file).toLowerCase() !== ".md") throw new Error("file must be a Markdown (.md) file")
    return readFileSync(content.file, "utf8")
  }
  if (content.markdown !== undefined) return content.markdown
  if (prior !== undefined) return prior
  throw new Error("provide markdown or a .md file")
}

export function expiresAfter(ttlMinutes: number): number {
  if (!Number.isInteger(ttlMinutes) || ttlMinutes < MIN_TTL_MINUTES)
    throw new Error("ttlMinutes must be an integer of at least " + MIN_TTL_MINUTES)
  return Date.now() + ttlMinutes * 60_000
}
