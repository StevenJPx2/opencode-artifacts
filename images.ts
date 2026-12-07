import { readFileSync, statSync } from "node:fs"
import { MAX_IMAGE_BYTES, MAX_IMAGES, type ImageUpload } from "./protocol.ts"

// ![alt](src), ![alt](<src with spaces>) and ![alt](src "title"). The Worker cannot read this Mac's
// files, so every local image the Markdown names is read here and uploaded with it.
const IMAGE = /!\[[^\]]*\]\(\s*(?:<([^>]+)>|([^\s)]+))(?:\s+"[^"]*")?\s*\)/g

function isLocal(src: string): boolean {
  return !/^[a-z][a-z0-9+.-]*:/i.test(src) && !src.startsWith("//")
}

function decodePath(src: string): string {
  try {
    return decodeURIComponent(src)
  } catch {
    return src
  }
}

function readImage(src: string): ImageUpload {
  const path = decodePath(src)
  try {
    // Oversized files are refused before reading, so they are never uploaded.
    const size = statSync(path).size
    if (size > MAX_IMAGE_BYTES) return { error: `image is ${size} bytes, over the ${MAX_IMAGE_BYTES} byte limit; use a smaller file` }
    return { data: readFileSync(path).toString("base64") }
  } catch (error) {
    return { error: "could not read image: " + (error instanceof Error ? error.message : String(error)) }
  }
}

export function collectImages(markdown: string): Record<string, ImageUpload> {
  const images: Record<string, ImageUpload> = {}
  for (const match of markdown.matchAll(IMAGE)) {
    const src = match[1] ?? match[2] ?? ""
    if (!isLocal(src) || Object.hasOwn(images, src)) continue
    if (Object.keys(images).length >= MAX_IMAGES) break
    images[src] = readImage(src)
  }
  return images
}
