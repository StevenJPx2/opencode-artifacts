import { MAX_IMAGE_BYTES } from "../../../../protocol.ts"
import { escapeHtml } from "../escape.ts"
import type { Extension, RenderContext } from "../extension.ts"

const IMAGE_MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
}

const PNG = [137, 80, 78, 71, 13, 10, 26, 10]

function ascii(bytes: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...bytes.subarray(start, end))
}

function hasImageSignature(mime: string, bytes: Uint8Array): boolean {
  if (mime === "image/png") return PNG.every((byte, index) => bytes[index] === byte)
  if (mime === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  if (mime === "image/gif") return ascii(bytes, 0, 6) === "GIF87a" || ascii(bytes, 0, 6) === "GIF89a"
  return ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP"
}

function extensionOf(path: string): string {
  const dot = path.lastIndexOf(".")
  return dot > path.lastIndexOf("/") ? path.slice(dot).toLowerCase() : ""
}

function decodeBase64(data: string): Uint8Array | undefined {
  try {
    return Uint8Array.from(atob(data), (character) => character.charCodeAt(0))
  } catch {
    return undefined
  }
}

function errorBlock(ctx: RenderContext, id: string, message: string): string {
  ctx.report(message, id)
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

// Embeds a local image the plugin read and uploaded with the Markdown as a data URI figure.
function embedLocalImage(alt: string, src: string, ctx: RenderContext): string {
  const id = ctx.nextId("image")
  const extension = extensionOf(decodePath(src))
  const mime = IMAGE_MIME[extension]
  if (!mime) return errorBlock(ctx, id, `unsupported image type "${extension || "none"}"`)

  const upload = ctx.uploaded(src)
  if (!upload) return errorBlock(ctx, id, "image was not uploaded with the Markdown")
  if ("error" in upload) return errorBlock(ctx, id, upload.error)
  const bytes = decodeBase64(upload.data)
  if (!bytes) return errorBlock(ctx, id, "image data is not valid base64")
  if (bytes.length > MAX_IMAGE_BYTES) {
    return errorBlock(ctx, id, `image is ${bytes.length} bytes, over the ${MAX_IMAGE_BYTES} byte limit; use a smaller file`)
  }
  if (!hasImageSignature(mime, bytes)) return errorBlock(ctx, id, "image content does not match its file type")

  const caption = escapeHtml(alt)
  return `<figure id="${escapeHtml(id)}" class="artifact-image" data-zoom><img src="data:${mime};base64,${upload.data}" alt="${caption}" /><figcaption>${caption}</figcaption></figure>`
}

export const localImages: Extension = {
  name: "local-images",
  image: ({ src, alt }, ctx) => {
    if (!isRemote(src)) return embedLocalImage(alt, src, ctx)
    // data: URIs are already embedded and load; pages never fetch anything else.
    if (/^data:image\//i.test(src)) return undefined
    return errorBlock(ctx, ctx.nextId("image"), "remote image " + src + " is not loaded; embed a local file instead")
  },
}
