import { afterAll, describe, expect, test } from "vite-plus/test"
import { createHash } from "node:crypto"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { composeContent, renderMarkdown, renderPage } from "./render/document.ts"
import { stylesheet } from "./render/theme.ts"
import { MAX_HTML_BYTES, isValidId, securityHeaders } from "./protocol.ts"
import { HEALTH_SERVICE, handleRequest, routeRequest, startServer } from "./server.ts"
import {
  artifactPath,
  createId,
  deleteRecord,
  isExpired,
  isValidRecord,
  readRecord,
  sweepRecords,
  validateInput,
  writeRecord,
} from "./store.ts"
import { editTool, replaceFirst } from "./tools/edit.ts"
import { publishTool } from "./tools/publish.ts"
import { statusTool } from "./tools/status.ts"
import { finishWithin, type Built } from "./jobs.ts"

const F = String.fromCharCode(96).repeat(3)
const cacheRoot = mkdtempSync(join(tmpdir(), "opencode-artifacts-test-"))
process.env.XDG_CACHE_HOME = cacheRoot

afterAll(() => {
  delete process.env.XDG_CACHE_HOME
  rmSync(cacheRoot, { recursive: true, force: true })
})

describe("artifact host helpers", () => {
  test("validates ids and routes only artifact hostnames", async () => {
    const id = createId()
    expect(id).toMatch(/^[0-9a-f]{6}$/)
    expect(isValidId(id)).toBe(true)
    expect(isValidId("a".repeat(5))).toBe(false)
    expect(isValidId("g".repeat(6))).toBe(false)

    // Only the local preview is served; public copies come from the Worker.
    expect(routeRequest("at.stjhn.xyz", `/${id}`)).toEqual({ kind: "not-found" })

    expect(routeRequest("127.0.0.1:41783", "/health")).toEqual({ kind: "health" })
    expect(routeRequest("localhost", "/health")).toEqual({ kind: "health" })
    expect(routeRequest("127.0.0.1", `/${id}`)).toEqual({ kind: "not-found" })
    expect(routeRequest("127.0.0.1", `/__artifact/${id}`)).toEqual({ kind: "artifact", id })
    expect(routeRequest("localhost", `/__artifact/${id}`)).toEqual({ kind: "artifact", id })
    expect(routeRequest("127.0.0.1", "/__artifact/nope")).toEqual({ kind: "not-found" })
    expect(routeRequest("example.com", "/health")).toEqual({ kind: "not-found" })
    expect(routeRequest("example.com", "/")).toEqual({ kind: "not-found" })
  })

  test("detects expiry and deletes expired records", async () => {
    const id = createId()
    const record = { title: "Expired", html: "<p>x</p>", expiresAt: 100 }
    expect(isExpired(record, 100)).toBe(true)
    writeRecord(id, record)
    expect(readRecord(id, 101)).toBeNull()
  })

  test("validates title, html bytes, and ttl minimum", async () => {
    expect(() => validateInput("", "x")).toThrow()
    expect(() => validateInput("a".repeat(201), "x")).toThrow()
    expect(() => validateInput("x", "")).toThrow()
    expect(() => validateInput("x", "é".repeat(MAX_HTML_BYTES / 2 + 1))).toThrow()
    expect(() => validateInput("x", "x", 0)).toThrow()
    expect(() => validateInput("x", "x", 241)).not.toThrow()
    expect(() => validateInput("x", "x", 60)).not.toThrow()
  })

  test("rejects invalid or corrupt records", async () => {
    expect(isValidRecord(null)).toBe(false)
    expect(isValidRecord({ title: "x", html: "y", expiresAt: "soon" })).toBe(false)
    expect(isValidRecord({ title: "x", html: "y", expiresAt: NaN })).toBe(false)
    expect(isValidRecord({ title: "", html: "y", expiresAt: Date.now() + 1000 })).toBe(false)
    expect(isValidRecord({ title: "x", html: "y", expiresAt: Date.now() + 1000 })).toBe(true)
    expect(isValidRecord({ title: "x", html: "y", expiresAt: Date.now() + 1000, scriptHashes: ["sha256-" + "A".repeat(43) + "="] })).toBe(
      true,
    )
    expect(isValidRecord({ title: "x", html: "y", expiresAt: Date.now() + 1000, scriptHashes: ["'unsafe-inline'"] })).toBe(false)
  })

  test("renders a titled, themed document", async () => {
    expect(stylesheet()).toContain("#282828")
    const document = await renderMarkdown("# hi", { title: '<b>& "x"</b>' })
    expect(document).toMatch(/^<!DOCTYPE html>/i)
    expect(document).toContain("<style>")
    expect(document).toMatch(/<h1[^>]*>hi<\/h1>/)
    expect(document).toContain("--a-bg: #282828")
    expect(document).toContain("<title>&lt;b&gt;&amp; &quot;x&quot;&lt;/b&gt;</title>")
  })

  test("renders Markdown and replaces the first matching patch string", async () => {
    expect(await renderMarkdown("# Hello")).toMatch(/<h1[^>]*>Hello<\/h1>/)
    expect(replaceFirst("one two two", "two", "three")).toBe("one three two")
    expect(() => replaceFirst("one", "missing", "x")).toThrow("patch search text not found")
  })

  test("composes Markdown and carries the prior Markdown and theme over on edit", async () => {
    const first = await composeContent({ markdown: "# Raw", theme: "gruvbox-light" }, {}, "Doc Title")
    expect(first.html).toMatch(/<h1[^>]*>Raw<\/h1>/)
    expect(first.html).toContain("<title>Doc Title</title>")
    expect(first).toMatchObject({ markdown: "# Raw", theme: "gruvbox-light" })

    const retitled = await composeContent({}, { markdown: "# Old", theme: "gruvbox-light" }, "New Title")
    expect(retitled.html).toMatch(/<h1[^>]*>Old<\/h1>/)
    expect(retitled.html).toContain('data-mode="light"')
    expect(retitled.html).toContain("<title>New Title</title>")

    const rethemed = await composeContent({ theme: "gruvbox-dark" }, { markdown: "# Old", theme: "gruvbox-light" })
    expect(rethemed.theme).toBe("gruvbox-dark")
    expect(rethemed.html).toContain('data-mode="dark"')

    await expect(composeContent({})).rejects.toThrow("provide markdown")
  })

  test("loads Markdown files and refuses other files", async () => {
    const markdownPath = join(cacheRoot, "artifact.md")
    const htmlPath = join(cacheRoot, "artifact.html")
    writeFileSync(markdownPath, "# From file")
    writeFileSync(htmlPath, "<p>html</p>")

    expect((await composeContent({ file: markdownPath })).markdown).toBe("# From file")
    await expect(composeContent({ file: htmlPath })).rejects.toThrow(".md")
    await expect(composeContent({ file: markdownPath, markdown: "x" })).rejects.toThrow("not both")
  })

  test("hashes the page's own scripts and never a script written in the Markdown", async () => {
    const { html, scriptHashes } = await renderPage("# Hi\n\n<script>alert(1)</script>")
    const scripts = Array.from(html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g), (match) => match[1] ?? "")
    const hashOf = (text: string) => "sha256-" + createHash("sha256").update(text).digest("base64")
    expect(scripts.map(hashOf).filter((hash) => scriptHashes.includes(hash))).toHaveLength(scriptHashes.length)
    expect(scriptHashes.length).toBe(2)
    expect(scriptHashes).not.toContain(hashOf("alert(1)"))
  })

  test("records with a retired palette keep loading, without the theme name", () => {
    const id = createId()
    writeFileSync(
      artifactPath(id),
      JSON.stringify({ title: "Old", html: "<p>old</p>", markdown: "old", theme: "nord", expiresAt: Date.now() + 60_000 }),
    )
    const record = readRecord(id)
    expect(record).toMatchObject({ title: "Old", html: "<p>old</p>" })
    expect(record?.theme).toBeUndefined()
  })

  test("artifact_publish lists the blocks that failed to render in its result", async () => {
    const server = startServer(0)
    process.env.OPENCODE_ARTIFACT_PORT = String(server.port)
    process.env.OPENCODE_ARTIFACT_LOCAL_BASE_URL = "http://127.0.0.1:" + server.port
    try {
      const raw = await publishTool.execute({ title: "Problems", markdown: "# Title\n\n" + F + "mermaid\nflowchart LR\n  A -->\n" + F })
      const result = JSON.parse(raw.content) as { localUrl: string; problems: { line: number; block: string; message: string }[] }
      expect(result.problems).toEqual([{ line: 3, block: "mermaid1", message: expect.stringContaining("Parse error") }])
      // The page still published, with the error box in place.
      expect(await (await fetch(result.localUrl)).text()).toContain('id="mermaid1"')
    } finally {
      delete process.env.OPENCODE_ARTIFACT_PORT
      delete process.env.OPENCODE_ARTIFACT_LOCAL_BASE_URL
      await server.stop()
    }
  })

  test("past the deadline, an artifact shows a Generating… page until the build lands; artifact_status reports it", async () => {
    const server = startServer(0)
    process.env.OPENCODE_ARTIFACT_PORT = String(server.port)
    process.env.OPENCODE_ARTIFACT_LOCAL_BASE_URL = "http://127.0.0.1:" + server.port
    process.env.OPENCODE_ARTIFACT_DEADLINE_MS = "0"
    try {
      const id = createId()
      const expiresAt = Date.now() + 60_000
      let land: (built: Built) => void = () => {}
      const built = new Promise<Built>((resolve) => (land = resolve))
      const first = JSON.parse(await finishWithin({ id, placeholder: { title: "Slow", expiresAt } }, () => built)) as {
        status: string
        localUrl: string
      }
      expect(first.status).toBe("generating")
      expect(await (await fetch(first.localUrl)).text()).toContain("Generating Slow…")
      expect(JSON.parse((await statusTool.execute({ id })).content)).toEqual({ id, status: "generating" })
      await expect(editTool.execute({ id, title: "Again" })).rejects.toThrow("still generating")

      land({
        record: { title: "Slow", html: "<h1>done</h1>", scriptHashes: [], markdown: "# done", expiresAt },
        problems: [{ line: 1, block: "mermaid1", message: "x" }],
      })
      let status: { status: string; problems?: unknown[] } = { status: "generating" }
      for (let attempt = 0; attempt < 50 && status.status === "generating"; attempt++) {
        await Bun.sleep(20)
        status = JSON.parse((await statusTool.execute({ id })).content) as typeof status
      }
      expect(status).toMatchObject({ status: "ready", problems: [{ line: 1, block: "mermaid1", message: "x" }] })
      expect(await (await fetch(first.localUrl)).text()).toBe("<h1>done</h1>")

      const failing = createId()
      const failed = JSON.parse(
        await finishWithin({ id: failing, placeholder: { title: "Bad", expiresAt } }, async () => {
          await Bun.sleep(20)
          throw new Error("boom")
        }),
      ) as {
        localUrl: string
      }
      await Bun.sleep(50)
      expect(JSON.parse((await statusTool.execute({ id: failing })).content)).toEqual({ id: failing, status: "failed", error: "boom" })
      expect(await (await fetch(failed.localUrl)).text()).toContain("failed to render: boom")
    } finally {
      delete process.env.OPENCODE_ARTIFACT_PORT
      delete process.env.OPENCODE_ARTIFACT_LOCAL_BASE_URL
      delete process.env.OPENCODE_ARTIFACT_DEADLINE_MS
      await server.stop()
    }
  })

  test("builds required security headers with quoted CSP", async () => {
    const headers = securityHeaders()
    expect(headers.get("Content-Type")).toBe("text/html; charset=utf-8")
    expect(headers.get("Cache-Control")).toBe("no-store")
    expect(headers.get("X-Content-Type-Options")).toBe("nosniff")
    expect(headers.get("Referrer-Policy")).toBe("no-referrer")
    expect(headers.get("Content-Security-Policy")).toBe(
      "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; script-src 'none'; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    )

    const hash = "sha256-" + "A".repeat(43) + "="
    expect(securityHeaders([hash]).get("Content-Security-Policy")).toContain("script-src '" + hash + "'; connect-src 'none'")
  })

  test("health reports the artifact service identity", async () => {
    const response = handleRequest(new Request("http://127.0.0.1/health"))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ service: HEALTH_SERVICE })
  })

  test("sweeps expired and corrupt records on startup", async () => {
    const liveId = createId()
    writeRecord(liveId, { title: "Live", html: "<p>live</p>", expiresAt: Date.now() + 60_000 })

    const expiredId = createId()
    writeRecord(expiredId, { title: "Expired", html: "<p>x</p>", expiresAt: Date.now() - 1 })

    const corruptId = createId()
    writeRecord(corruptId, { title: "Corrupt", html: "x", expiresAt: Date.now() + 60_000 })
    writeFileSync(artifactPath(corruptId), "{not json")

    expect(sweepRecords()).toBe(2)
    expect(readRecord(liveId)).not.toBeNull()
    expect(readRecord(expiredId)).toBeNull()
    expect(readRecord(corruptId)).toBeNull()
  })

  test("deletes an existing record and reports missing or invalid ids", async () => {
    const id = createId()
    expect(deleteRecord(id)).toBe(false)
    writeRecord(id, { title: "Gone", html: "<p>gone</p>", expiresAt: Date.now() + 60_000 })
    expect(deleteRecord(id)).toBe(true)
    expect(readRecord(id)).toBeNull()
    expect(deleteRecord("nope")).toBe(false)
  })

  test("serves the local preview route, rejects methods and missing ids", async () => {
    const id = createId()
    writeRecord(id, { title: "Live", html: "<h1>live</h1>", expiresAt: Date.now() + 60_000 })
    const server = startServer(0)

    try {
      const localResponse = await fetch(`http://127.0.0.1:${server.port}/__artifact/${id}`)
      expect(localResponse.status).toBe(200)
      expect(await localResponse.text()).toBe("<h1>live</h1>")
      expect(localResponse.headers.get("cache-control")).toBe("no-store")

      const methodResponse = await fetch(`http://127.0.0.1:${server.port}/__artifact/${id}`, { method: "POST" })
      expect(methodResponse.status).toBe(405)

      const missingResponse = await fetch(`http://127.0.0.1:${server.port}/__artifact/${"a".repeat(6)}`)
      expect(missingResponse.status).toBe(404)

      const wrongHostResponse = await fetch(`http://127.0.0.1:${server.port}/${id}`)
      expect(wrongHostResponse.status).toBe(404)

      const healthResponse = await fetch(`http://127.0.0.1:${server.port}/health`)
      expect(healthResponse.status).toBe(200)
      expect(await healthResponse.json()).toEqual({ service: HEALTH_SERVICE })
    } finally {
      await server.stop()
    }
  })
})
