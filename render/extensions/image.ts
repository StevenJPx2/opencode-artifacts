import { readFileSync } from "node:fs"
import { extname } from "node:path"
import { escapeHtml } from "../escape.ts"
import type { Extension } from "../extension.ts"

export const MAX_IMAGE_BYTES = 100_000

const IMAGE_MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
}

function hasImageSignature(mime: string, bytes: Buffer): boolean {
  if (mime === "image/png") return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  if (mime === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  if (mime === "image/gif") {
    const header = bytes.subarray(0, 6).toString("ascii")
    return header === "GIF87a" || header === "GIF89a"
  }
  return bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP"
}

function errorBlock(id: string, message: string): string {
  return `<figure id="${escapeHtml(id)}" class="artifact-image artifact-image-error artifact-error" role="alert">Image could not be embedded: ${escapeHtml(message)}</figure>`
}

function isRemote(src: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(src) || src.startsWith("//")
}

function decodePath(src: string): string {
  try {
    return decodeURIComponent(src)
  } catch {
    return src
  }
}

// Embeds a local image file as a data URI figure; remote URLs are left to the page.
export function embedLocalImage(alt: string, src: string, id: string): string {
  const path = decodePath(src)
  const extension = extname(path).toLowerCase()
  const mime = IMAGE_MIME[extension]
  if (!mime) return errorBlock(id, `unsupported image type "${extension || "none"}"`)

  try {
    const bytes = readFileSync(path)
    if (bytes.length > MAX_IMAGE_BYTES) {
      return errorBlock(id, `image is ${bytes.length} bytes, over the ${MAX_IMAGE_BYTES} byte limit; use a smaller file`)
    }
    if (!hasImageSignature(mime, bytes)) return errorBlock(id, "image content does not match its file type")

    const caption = escapeHtml(alt)
    return `<figure id="${escapeHtml(id)}" class="artifact-image"><img src="data:${mime};base64,${bytes.toString("base64")}" alt="${caption}" /><figcaption>${caption}</figcaption></figure>`
  } catch (error) {
    return errorBlock(id, `could not read image: ${error instanceof Error ? error.message : String(error)}`)
  }
}

export const localImages: Extension = {
  name: "local-images",
  image: ({ src, alt }, ctx) => (isRemote(src) ? undefined : embedLocalImage(alt, src, ctx.nextId("image"))),
  styles: `
.artifact-image { margin: 1.25rem 0; text-align: center; }
.artifact-image img { display: block; margin: 0 auto; }
.artifact-image figcaption { color: var(--a-muted); font-size: 0.9rem; margin-top: 0.5rem; }
`,
}
