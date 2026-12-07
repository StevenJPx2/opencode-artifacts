import { describe, expect, test } from "bun:test"
import { MAX_HTML_BYTES } from "../protocol.ts"
import { handle, type ArtifactKV, type Env } from "./index.ts"

type Entry = { value: string; metadata: unknown; expiration: number }

function memoryKV(): ArtifactKV & { entries: Map<string, Entry> } {
  const entries = new Map<string, Entry>()
  return {
    entries,
    async getWithMetadata<M>(key: string) {
      const entry = entries.get(key)
      return entry ? { value: entry.value, metadata: entry.metadata as M } : { value: null, metadata: null }
    },
    async put(key, value, options) {
      entries.set(key, { value, metadata: options.metadata, expiration: options.expiration })
    },
    async delete(key) {
      entries.delete(key)
    },
  }
}

const TOKEN = "test-token"
const NOW = 1_700_000_000_000
const url = (path: string) => `https://at.stjhn.xyz${path}`

function put(env: Env, id: string, body: unknown, token = TOKEN) {
  return handle(
    new Request(url(`/${id}`), { method: "PUT", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body) }),
    env,
    NOW,
  )
}

describe("artifact Worker", () => {
  test("publishes, serves with the matching CSP, and deletes", async () => {
    const env = { ARTIFACTS: memoryKV(), WRITE_TOKEN: TOKEN }
    expect((await put(env, "abc123", { html: "<h1>hi</h1>", scriptHashes: [], expiresAt: NOW + 3_600_000 })).status).toBe(204)
    expect(env.ARTIFACTS.entries.get("abc123")?.expiration).toBe((NOW + 3_600_000) / 1000)

    const served = await handle(new Request(url("/abc123")), env)
    expect(served.status).toBe(200)
    expect(await served.text()).toBe("<h1>hi</h1>")
    expect(served.headers.get("content-security-policy")).toContain("script-src 'none'")

    const head = await handle(new Request(url("/abc123"), { method: "HEAD" }), env)
    expect(head.status).toBe(200)
    expect(await head.text()).toBe("")

    const removed = await handle(new Request(url("/abc123"), { method: "DELETE", headers: { Authorization: `Bearer ${TOKEN}` } }), env)
    expect(removed.status).toBe(204)
    expect((await handle(new Request(url("/abc123")), env)).status).toBe(404)
  })

  test("lets only the published script hashes run", async () => {
    const env = { ARTIFACTS: memoryKV(), WRITE_TOKEN: TOKEN }
    const hash = "sha256-" + "A".repeat(43) + "="
    await put(env, "def456", { html: "<script>x()</script>", scriptHashes: [hash], expiresAt: NOW + 60_000 })
    const served = await handle(new Request(url("/def456")), env)
    expect(served.headers.get("content-security-policy")).toContain("script-src '" + hash + "'; connect-src 'none'")
    expect((await put(env, "def456", { html: "<p>x</p>", scriptHashes: ["'unsafe-inline'"], expiresAt: NOW + 60_000 })).status).toBe(400)
  })

  test("rejects writes without the right token", async () => {
    const env = { ARTIFACTS: memoryKV(), WRITE_TOKEN: TOKEN }
    const body = { html: "<p>x</p>", scriptHashes: [], expiresAt: NOW + 60_000 }
    expect((await put(env, "abc123", body, "wrong")).status).toBe(401)
    expect((await put(env, "abc123", body, "")).status).toBe(401)
    const unauthenticated = await handle(new Request(url("/abc123"), { method: "DELETE" }), env)
    expect(unauthenticated.status).toBe(401)
    expect((await put({ ...env, WRITE_TOKEN: "" }, "abc123", body, "")).status).toBe(401)
    expect(env.ARTIFACTS.entries.size).toBe(0)
  })

  test("rejects invalid bodies, ids, and methods", async () => {
    const env = { ARTIFACTS: memoryKV(), WRITE_TOKEN: TOKEN }
    expect((await put(env, "abc123", { html: "", scriptHashes: [], expiresAt: NOW })).status).toBe(400)
    expect((await put(env, "abc123", { html: "x".repeat(MAX_HTML_BYTES + 1), scriptHashes: [], expiresAt: NOW })).status).toBe(400)
    expect((await put(env, "abc123", { html: "<p>x</p>" })).status).toBe(400)
    expect((await put(env, "nope", { html: "<p>x</p>", scriptHashes: [], expiresAt: NOW })).status).toBe(404)
    expect((await handle(new Request(url("/abc123"), { method: "POST" }), env)).status).toBe(405)
    expect((await handle(new Request(url("/")), env)).status).toBe(404)
  })

  test("keeps expirations at least a minute away, as KV requires", async () => {
    const env = { ARTIFACTS: memoryKV(), WRITE_TOKEN: TOKEN }
    await put(env, "abc123", { html: "<p>x</p>", scriptHashes: [], expiresAt: NOW + 5_000 })
    expect(env.ARTIFACTS.entries.get("abc123")?.expiration).toBe(NOW / 1000 + 60)
  })
})
