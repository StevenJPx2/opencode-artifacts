import { randomBytes } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"
import type { Source } from "./render/document.ts"
import { isThemeName, type ThemeName } from "./render/theme.ts"

export const DEFAULT_TTL_MINUTES = 240
export const MIN_TTL_MINUTES = 1
export const MAX_TITLE_CHARS = 200
export const MAX_HTML_BYTES = 500_000
export const ID_LENGTH = 6
export const ID_HEX = `[0-9a-f]{${ID_LENGTH}}`
export const ID_PATTERN = new RegExp(`^${ID_HEX}$`)

// Stored flat so records written by earlier versions still load.
export type ArtifactRecord = {
  title: string
  html: string
  expiresAt: number
  markdown?: string | undefined
  body?: string | undefined
  styles?: string | undefined
  theme?: ThemeName | undefined
}

export function createId(): string {
  return randomBytes(ID_LENGTH / 2).toString("hex")
}

export function isValidId(value: unknown): value is string {
  return typeof value === "string" && ID_PATTERN.test(value)
}

function optional(value: unknown, check: (value: unknown) => boolean): boolean {
  return value === undefined || check(value)
}

const isString = (value: unknown): boolean => typeof value === "string"

export function isValidRecord(value: unknown): value is ArtifactRecord {
  if (typeof value !== "object" || value === null) return false

  const record = value as Record<string, unknown>
  const { title, html, expiresAt } = record
  return (
    typeof title === "string" &&
    title.length >= 1 &&
    title.length <= MAX_TITLE_CHARS &&
    typeof html === "string" &&
    Buffer.byteLength(html, "utf8") >= 1 &&
    Buffer.byteLength(html, "utf8") <= MAX_HTML_BYTES &&
    typeof expiresAt === "number" &&
    Number.isFinite(expiresAt) &&
    optional(record.markdown, isString) &&
    optional(record.body, isString) &&
    optional(record.styles, isString) &&
    optional(record.theme, isThemeName)
  )
}

export function validateInput(title: string, html: string, ttlMinutes = DEFAULT_TTL_MINUTES): void {
  if (title.length < 1 || title.length > MAX_TITLE_CHARS) {
    throw new Error(`title must be 1..${MAX_TITLE_CHARS} characters`)
  }

  const htmlBytes = Buffer.byteLength(html, "utf8")
  if (htmlBytes < 1 || htmlBytes > MAX_HTML_BYTES) {
    throw new Error(`html must be 1..${MAX_HTML_BYTES} bytes`)
  }

  if (!Number.isInteger(ttlMinutes) || ttlMinutes < MIN_TTL_MINUTES) {
    throw new Error(`ttlMinutes must be an integer of at least ${MIN_TTL_MINUTES}`)
  }
}

export function isExpired(record: Pick<ArtifactRecord, "expiresAt">, now = Date.now()): boolean {
  return record.expiresAt <= now
}

export function recordSource(record: ArtifactRecord): Source | undefined {
  if (record.markdown !== undefined) return { markdown: record.markdown }
  if (record.body !== undefined) return { body: record.body }
  return undefined
}

export function sourceFields(source: Source): Pick<ArtifactRecord, "markdown" | "body"> {
  return "markdown" in source ? { markdown: source.markdown } : { body: source.body }
}

export function artifactDirectory(): string {
  return join(process.env.XDG_CACHE_HOME ?? join(homedir(), ".cache"), "opencode-artifacts")
}

export function artifactPath(id: string): string {
  return join(artifactDirectory(), `${id}.json`)
}

export function writeRecord(id: string, record: ArtifactRecord): void {
  if (!isValidId(id)) throw new Error("invalid artifact id")

  const directory = artifactDirectory()
  mkdirSync(directory, { recursive: true })

  const temporaryPath = join(directory, `.${id}.${process.pid}.${Date.now()}.tmp`)
  writeFileSync(temporaryPath, JSON.stringify(record), "utf8")
  renameSync(temporaryPath, artifactPath(id))
}

// Reads a live record, removing the file when it is corrupt or expired.
function loadLive(path: string, now: number): ArtifactRecord | null {
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, "utf8"))
    if (isValidRecord(parsed) && !isExpired(parsed, now)) return parsed
  } catch {
    // corrupt JSON is removed below
  }
  rmSync(path, { force: true })
  return null
}

export function readRecord(id: string, now = Date.now()): ArtifactRecord | null {
  if (!isValidId(id)) return null

  const path = artifactPath(id)
  return existsSync(path) ? loadLive(path, now) : null
}

export function deleteRecord(id: string): boolean {
  if (!isValidId(id)) return false

  const path = artifactPath(id)
  if (!existsSync(path)) return false
  rmSync(path, { force: true })
  return true
}

export function sweepRecords(now = Date.now()): number {
  const directory = artifactDirectory()
  if (!existsSync(directory)) return 0

  return readdirSync(directory)
    .filter((entry) => entry.endsWith(".json"))
    .filter((entry) => loadLive(join(directory, entry), now) === null).length
}
