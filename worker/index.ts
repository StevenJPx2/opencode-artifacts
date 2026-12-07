import { ID_HEX, MAX_HTML_BYTES, isPublishRequest, isScriptHashes, securityHeaders } from "../protocol.ts"

// The subset of Workers KV this Worker uses; the real KVNamespace satisfies it structurally.
export type ArtifactKV = {
  getWithMetadata<M>(key: string): Promise<{ value: string | null; metadata: M | null }>
  put(key: string, value: string, options: { expiration: number; metadata: Meta }): Promise<void>
  delete(key: string): Promise<void>
}

export type Env = { ARTIFACTS: ArtifactKV; WRITE_TOKEN: string }

type Meta = { scriptHashes: string[] }

const ROUTE = new RegExp(`^/(${ID_HEX})$`)
// KV rejects expirations less than 60 seconds away.
const MIN_EXPIRATION_SECONDS = 60
// JSON escaping can inflate HTML; this bounds what we parse, isPublishRequest bounds the HTML itself.
const MAX_REQUEST_BYTES = MAX_HTML_BYTES * 2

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

async function readJson(request: Request): Promise<unknown> {
  // The plugin gzips uploads (about 4x smaller); the inflated size is capped while reading.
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
  } catch {
    return undefined
  }
  text += decoder.decode()
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

async function serve(id: string, env: Env, head: boolean): Promise<Response> {
  const { value, metadata } = await env.ARTIFACTS.getWithMetadata<Meta>(id)
  if (value === null) return new Response("Not found", { status: 404 })
  // Entries written before script hashes existed carry other metadata; they run no scripts.
  const scriptHashes = metadata?.scriptHashes
  const headers = securityHeaders(isScriptHashes(scriptHashes) ? scriptHashes : [])
  return new Response(head ? null : value, { headers })
}

async function publish(id: string, request: Request, env: Env, now: number): Promise<Response> {
  const body = await readJson(request)
  if (!isPublishRequest(body)) return new Response("Invalid artifact", { status: 400 })

  const expiration = Math.max(Math.ceil(body.expiresAt / 1000), Math.floor(now / 1000) + MIN_EXPIRATION_SECONDS)
  await env.ARTIFACTS.put(id, body.html, { expiration, metadata: { scriptHashes: body.scriptHashes } })
  return new Response(null, { status: 204 })
}

export async function handle(request: Request, env: Env, now = Date.now()): Promise<Response> {
  const id = new URL(request.url).pathname.match(ROUTE)?.[1]
  if (!id) return new Response("Not found", { status: 404 })

  switch (request.method) {
    case "GET":
    case "HEAD":
      return serve(id, env, request.method === "HEAD")
    case "PUT":
    case "DELETE":
      if (!(await authorized(request, env.WRITE_TOKEN))) return new Response("Unauthorized", { status: 401 })
      if (request.method === "PUT") return publish(id, request, env, now)
      await env.ARTIFACTS.delete(id)
      return new Response(null, { status: 204 })
    default:
      return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD, PUT, DELETE" } })
  }
}

export default {
  fetch: (request: Request, env: Env) => handle(request, env),
}
