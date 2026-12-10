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
import { isViewName } from "./views.ts"

// The subset of Workers KV used here; the real KVNamespace satisfies it structurally.
export type ArtifactKV = {
  getWithMetadata<M>(key: string): Promise<{ value: string | null; metadata: M | null }>
  put(key: string, value: string, options: { expiration: number; metadata: Meta }): Promise<void>
  delete(key: string): Promise<void>
  list<M>(options: {
    cursor?: string
  }): Promise<{ keys: { name: string; expiration?: number; metadata?: M }[]; list_complete: boolean; cursor?: string }>
}

// Every deploy gets a new id; a page rendered by an older deploy is rendered again when viewed,
// so fixes to rendering reach every artifact.
declare const __RENDER_VERSION__: string
const RENDER_VERSION = __RENDER_VERSION__

// v2 entries hold this record as JSON. Older entries hold finished HTML, with the hashes of the
// inline scripts it may run in metadata; they are served as they are until they expire.
// v2 metadata also carries what the home page lists, so listing needs no reads (absent on entries
// stored before the home page existed).
type Meta = { v: 2; title?: string; published?: number | undefined; updated?: number | undefined } | { scriptHashes: string[] }

type StoredArtifact = {
  renderVersion: string
  title: string
  markdown: string
  theme: string | undefined
  // Absent on records stored before views existed: they open in the reading view.
  view?: string | undefined
  expiresAt: number
  images: Record<string, ImageUpload>
  body: string
  headings: MarkdownHeading[]
  problems: Problem[]
  // Epoch ms. Absent on records stored before dates were recorded; set by their next edit.
  dates?: ArtifactDates | undefined
}

export type ArtifactDates = { published: number; updated: number }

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

type Source = Pick<StoredArtifact, "title" | "markdown" | "theme" | "view" | "expiresAt" | "images" | "dates">

async function render(source: Source): Promise<StoredArtifact> {
  const { body, headings, problems } = await renderBody(source.markdown, source.images)
  const { title, markdown, theme, view, expiresAt, images, dates } = source
  return { title, markdown, theme, view, expiresAt, images, dates, renderVersion: RENDER_VERSION, body, headings, problems }
}

// The publish date comes from the plugin on edits; it can never be later than now.
function datesFor(request: PublishRequest, now: number): ArtifactDates {
  return { published: Math.min(request.publishedAt ?? now, now), updated: now }
}

async function store(kv: ArtifactKV, id: string, artifact: StoredArtifact, now: number): Promise<void> {
  const expiration = Math.max(Math.ceil(artifact.expiresAt / 1000), Math.floor(now / 1000) + MIN_EXPIRATION_SECONDS)
  await kv.put(id, JSON.stringify(artifact), {
    expiration,
    metadata: { v: 2, title: artifact.title, published: artifact.dates?.published, updated: artifact.dates?.updated },
  })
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
export async function handleWrite(
  kv: ArtifactKV,
  token: string,
  id: string,
  request: Request,
  later: (work: Promise<unknown>) => void,
  now = Date.now(),
): Promise<Response> {
  if (!(await authorized(request, token))) return new Response("Unauthorized", { status: 401 })
  if (request.method === "DELETE") {
    await kv.delete(id)
    return new Response(null, { status: 204 })
  }
  if (request.method === "GET") {
    const view = await load(kv, id)
    if (view?.kind !== "page") return new Response("Not found", { status: 404 })
    const { title, markdown, theme, view: opensIn, expiresAt, dates } = view.artifact
    return json({ title, markdown, theme, view: opensIn, expiresAt, publishedAt: dates?.published } satisfies ArtifactSource)
  }
  if (request.method !== "PUT") return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD, PUT, DELETE" } })

  const body = await readJson(request)
  if (!isPublishRequest(body)) return new Response("Invalid artifact", { status: 400 })
  const theme = body.theme !== undefined && isThemeName(body.theme) ? body.theme : undefined
  const opensIn = isViewName(body.view) ? body.view : undefined
  const { title, markdown, expiresAt, images } = body
  const artifact = await render({ title, markdown, theme, view: opensIn, expiresAt, images, dates: datesFor(body, now) })
  // KV writes go to its central stores (~0.4 s); the reply does not wait for them.
  later(store(kv, id, artifact, now))
  return json({ problems: artifact.problems } satisfies PublishResponse)
}

type ListedArtifact = {
  id: string
  title: string
  published?: number | undefined
  updated?: number | undefined
  expiresAt?: number | undefined
}

// The title of a page stored as finished HTML.
function legacyTitle(html: string): string {
  return /<title>([^<]*)<\/title>/.exec(html)?.[1]?.trim() ?? ""
}

async function describe(kv: ArtifactKV, name: string, metadata: Meta | undefined): Promise<Omit<ListedArtifact, "id" | "expiresAt">> {
  if (metadata && "v" in metadata && metadata.title !== undefined)
    return { title: metadata.title, published: metadata.published, updated: metadata.updated }
  const view = await load(kv, name)
  if (view?.kind === "page")
    return { title: view.artifact.title, published: view.artifact.dates?.published, updated: view.artifact.dates?.updated }
  return { title: view ? legacyTitle(view.html) : "" }
}

// GET /api/artifacts: every page that has not expired, newest first, for the owner's home page.
export async function handleList(kv: ArtifactKV, token: string, request: Request): Promise<Response> {
  if (!(await authorized(request, token))) return new Response("Unauthorized", { status: 401 })
  const listed: ListedArtifact[] = []
  let cursor: string | undefined
  do {
    const page = await kv.list<Meta>(cursor === undefined ? {} : { cursor })
    const described = await Promise.all(
      page.keys.map(async (key) => ({
        id: key.name,
        ...(await describe(kv, key.name, key.metadata)),
        expiresAt: key.expiration === undefined ? undefined : key.expiration * 1000,
      })),
    )
    listed.push(...described)
    cursor = page.list_complete ? undefined : page.cursor
  } while (cursor !== undefined)
  listed.sort((a, b) => (b.updated ?? b.published ?? 0) - (a.updated ?? a.published ?? 0))
  return json(listed)
}
