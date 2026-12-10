// The contract between the plugin and the Worker (site/). Keep it free of Node and Bun APIs: the
// Worker bundles this file too.

// New ids are 8 hex characters, too many to collide in practice, so publishing never checks for
// one; links from before are 6.
export const ID_LENGTH = 8
const ID_PATTERN = /^(?:[0-9a-f]{6}|[0-9a-f]{8})$/
const MAX_MARKDOWN_BYTES = 1_000_000
export const MAX_TITLE_CHARS = 200
export const MAX_IMAGES = 50
export const MAX_IMAGE_BYTES = 100_000
// Base64 of the largest image the page embeds (100 KB), with room to spare.
const MAX_IMAGE_DATA_CHARS = 140_000

export function isValidId(value: unknown): value is string {
  return typeof value === "string" && ID_PATTERN.test(value)
}

// A local image the plugin read for the Markdown: its bytes in base64, or why it could not be read.
export type ImageUpload = { data: string } | { error: string }

// Body of PUT /<id>. images are keyed by the src as written in the Markdown. expiresAt is epoch ms.
export type PublishRequest = {
  title: string
  markdown: string
  theme?: string | undefined
  // The view the page opens in (site/src/views.ts); readers can still switch.
  view?: string | undefined
  expiresAt: number
  images: Record<string, ImageUpload>
  // On edits, when the artifact was first published (from its source); absent on a new artifact.
  publishedAt?: number | undefined
}

// Something in the Markdown that could not render; line is the block's first line.
export type Problem = { line: number | undefined; block: string | undefined; message: string }

// Reply to PUT /<id>: the page is live, with problems shown as error boxes in it.
export type PublishResponse = { problems: Problem[] }

// Reply to GET /<id>?source: what an edit starts from.
export type ArtifactSource = {
  title: string
  markdown: string
  theme: string | undefined
  view: string | undefined
  expiresAt: number
  // Absent for artifacts published before dates were recorded.
  publishedAt: number | undefined
}

function utf8Bytes(text: string): number {
  return new TextEncoder().encode(text).byteLength
}

function isImageUpload(value: unknown): value is ImageUpload {
  if (typeof value !== "object" || value === null) return false
  const { data, error } = value as Record<string, unknown>
  return (typeof data === "string" && data.length <= MAX_IMAGE_DATA_CHARS) || typeof error === "string"
}

export function isPublishRequest(value: unknown): value is PublishRequest {
  if (typeof value !== "object" || value === null) return false
  const { title, markdown, theme, view, expiresAt, images, publishedAt } = value as Record<string, unknown>
  if (typeof images !== "object" || images === null || Array.isArray(images)) return false
  const uploads = Object.values(images)
  return (
    typeof title === "string" &&
    title.length >= 1 &&
    title.length <= MAX_TITLE_CHARS &&
    typeof markdown === "string" &&
    utf8Bytes(markdown) <= MAX_MARKDOWN_BYTES &&
    (theme === undefined || typeof theme === "string") &&
    (view === undefined || typeof view === "string") &&
    typeof expiresAt === "number" &&
    Number.isFinite(expiresAt) &&
    (publishedAt === undefined || (typeof publishedAt === "number" && Number.isFinite(publishedAt))) &&
    uploads.length <= MAX_IMAGES &&
    uploads.every(isImageUpload)
  )
}
