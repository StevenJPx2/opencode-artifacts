import type { MarkdownHeading } from "@astrojs/markdown-remark"
import {
  isPublishRequest,
  type ArtifactSource,
  type ImageUpload,
  type Problem,
  type PublishRequest,
  type PublishResponse,
} from "../../protocol.ts"
import { renderBody } from "./render/render.ts"
import { isThemeName } from "./render/theme.ts"

// The subset of Workers KV used here; the real KVNamespace satisfies it structurally.
export type ArtifactKV = {
  getWithMetadata<M>(key: string): Promise<{ value: string | null; metadata: M | null }>
  put(key: string, value: string, options: { expiration: number; metadata: Meta }): Promise<void>
  delete(key: string): Promise<void>
}

// Every deploy gets a new id; a page rendered by an older deploy is rendered again when viewed,
// so fixes to rendering reach every artifact.
declare const __RENDER_VERSION__: string
const RENDER_VERSION = __RENDER_VERSION__

// v2 entries hold this record as JSON. Older entries hold finished HTML, with the hashes of the
// inline scripts it may run in metadata; they are served as they are until they expire.
type Meta = { v: 2 } | { scriptHashes: string[] }

type StoredArtifact = {
  renderVersion: string
  title: string
  markdown: string
  theme: string | undefined
  expiresAt: number
  images: Record<string, ImageUpload>
  body: string
  headings: MarkdownHeading[]
  problems: Problem[]
}

export type View = { kind: "page"; artifact: StoredArtifact } | { kind: "legacy"; html: string; scriptHashes: string[] }

// KV rejects expirations less than 60 seconds away.
const MIN_EXPIRATION_SECONDS = 60
// JSON and base64 inflate the Markdown and images; this bounds what is parsed, isPublishRequest the parts.
const MAX_REQUEST_BYTES = 10_000_000

async function digest(value: string): Promise<ArrayBuffer> {
  return crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))
}

// Hashing first gives equal-length inputs, so the constant-time loop leaks neither content nor length.
async function authorized(request: Request, token: string): Promise<boolean> {
  const header = request.headers.get("authorization") ?? ""
  if (!token || !header.startsWith("Bearer ")) return false
  const [given, expected] = (await Promise.all([digest(header.slice(7)), digest(token)])).map((hash) => new Uint8Array(hash))
  if (!given || !expected) return false
  let difference = 0
  for (let index = 0; index < expected.length; index++) difference |= (given[index] ?? 0) ^ (expected[index] ?? 0)
  return difference === 0
}

// The plugin gzips uploads; the inflated size is capped while reading.
async function readJson(request: Request): Promise<unknown> {
  const gzipped = request.headers.get("content-encoding")?.toLowerCase() === "gzip"
  const body = gzipped && request.body ? request.body.pipeThrough(new DecompressionStream("gzip")) : request.body
  if (!body) return undefined
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let text = ""
  try {
    for (let read = await reader.read(); !read.done; read = await reader.read()) {
      text += decoder.decode(read.value, { stream: true })
      if (text.length > MAX_REQUEST_BYTES) {
        await reader.cancel()
        return undefined
      }
    }
    text += decoder.decode()
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

async function render(request: Omit<PublishRequest, "theme"> & { theme: string | undefined }): Promise<StoredArtifact> {
  const { body, headings, problems } = await renderBody(request.markdown, request.images)
  return { ...request, renderVersion: RENDER_VERSION, body, headings, problems }
}

async function store(kv: ArtifactKV, id: string, artifact: StoredArtifact, now: number): Promise<void> {
  const expiration = Math.max(Math.ceil(artifact.expiresAt / 1000), Math.floor(now / 1000) + MIN_EXPIRATION_SECONDS)
  await kv.put(id, JSON.stringify(artifact), { expiration, metadata: { v: 2 } })
}

async function load(kv: ArtifactKV, id: string): Promise<View | undefined> {
  const { value, metadata } = await kv.getWithMetadata<Meta>(id)
  if (value === null) return undefined
  if (metadata && "v" in metadata) return { kind: "page", artifact: JSON.parse(value) as StoredArtifact }
  const hashes = metadata && "scriptHashes" in metadata ? metadata.scriptHashes : []
  return { kind: "legacy", html: value, scriptHashes: Array.isArray(hashes) ? hashes : [] }
}

// A page from an older deploy is rendered again now; saving it back happens after the response.
export async function loadForView(
  kv: ArtifactKV,
  id: string,
  later: (work: Promise<unknown>) => void,
  now = Date.now(),
): Promise<View | undefined> {
  const view = await load(kv, id)
  if (view?.kind !== "page" || view.artifact.renderVersion === RENDER_VERSION) return view
  const artifact = await render(view.artifact)
  later(store(kv, id, artifact, now))
  return { kind: "page", artifact }
}

function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } })
}

// PUT renders and stores, DELETE removes, GET ?source returns what an edit starts from.
export async function handleWrite(kv: ArtifactKV, token: string, id: string, request: Request, now = Date.now()): Promise<Response> {
  if (!(await authorized(request, token))) return new Response("Unauthorized", { status: 401 })
  if (request.method === "DELETE") {
    await kv.delete(id)
    return new Response(null, { status: 204 })
  }
  if (request.method === "GET") {
    const view = await load(kv, id)
    if (view?.kind !== "page") return new Response("Not found", { status: 404 })
    const { title, markdown, theme, expiresAt } = view.artifact
    return json({ title, markdown, theme, expiresAt } satisfies ArtifactSource)
  }
  if (request.method !== "PUT") return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD, PUT, DELETE" } })

  // A new artifact never replaces one that exists; the plugin picks another id.
  if (new URL(request.url).searchParams.has("create") && (await load(kv, id))) return new Response("Exists", { status: 409 })
  const body = await readJson(request)
  if (!isPublishRequest(body)) return new Response("Invalid artifact", { status: 400 })
  const theme = body.theme !== undefined && isThemeName(body.theme) ? body.theme : undefined
  const artifact = await render({ ...body, theme })
  await store(kv, id, artifact, now)
  return json({ problems: artifact.problems } satisfies PublishResponse)
}
