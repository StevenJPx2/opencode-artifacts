import { existsSync, readFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"
import { gzipSync } from "node:zlib"
import type { ArtifactSource, PublishRequest, PublishResponse } from "./protocol.ts"

const ARTIFACT_HOST = "at.stjhn.xyz"
const REQUEST_TIMEOUT_MS = 30_000

// The Worker renders and serves artifacts; writes need its token.
export type Remote = { baseUrl: string; token: string }

function workerTokenFile(): string {
  const configHome = process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config")
  return process.env.OPENCODE_ARTIFACT_WORKER_TOKEN_FILE ?? join(configHome, "opencode", "artifacts", "worker-token")
}

export function remoteConfig(): Remote {
  const path = workerTokenFile()
  const token = existsSync(path) ? readFileSync(path, "utf8").trim() : ""
  if (!token) throw new Error("artifacts need the Worker write token at " + path)
  const baseUrl = (process.env.OPENCODE_ARTIFACT_WORKER_URL ?? `https://${ARTIFACT_HOST}`).replace(/\/+$/, "")
  return { baseUrl, token }
}

export function remoteUrl(remote: Remote, id: string): string {
  return `${remote.baseUrl}/${id}`
}

async function send(remote: Remote, path: string, init: RequestInit): Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set("Authorization", `Bearer ${remote.token}`)
  const response = await fetch(remote.baseUrl + path, { ...init, headers, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
  if (response.status === 404) throw new Error("artifact not found or expired")
  if (!response.ok) throw new Error(`artifact Worker answered ${response.status} ${await response.text()}`.trim())
  return response
}

export async function pushArtifact(remote: Remote, id: string, request: PublishRequest): Promise<PublishResponse> {
  const response = await send(remote, "/" + id, {
    method: "PUT",
    headers: { "Content-Type": "application/json", "Content-Encoding": "gzip" },
    body: gzipSync(JSON.stringify(request)),
  })
  return (await response.json()) as PublishResponse
}

async function fetchSource(remote: Remote, id: string): Promise<ArtifactSource> {
  return (await (await send(remote, "/" + id + "?source", { method: "GET" })).json()) as ArtifactSource
}

export async function removeArtifact(remote: Remote, id: string): Promise<void> {
  await send(remote, "/" + id, { method: "DELETE" })
}

// What this process last sent for each artifact. KV reads can lag a write by seconds, so edits start
// from this rather than the Worker's copy, and a quick second edit never drops the first.
const sent = new Map<string, ArtifactSource>()

// publishedAt is the time this process sent the first version; the Worker's own clock may differ
// slightly, which only matters for display.
export function remember(id: string, { title, markdown, theme, view, expiresAt, publishedAt }: PublishRequest): void {
  sent.set(id, { title, markdown, theme, view, expiresAt, publishedAt: publishedAt ?? Date.now() })
}

export function forget(id: string): void {
  sent.delete(id)
}

export async function currentSource(remote: Remote, id: string): Promise<ArtifactSource> {
  return sent.get(id) ?? fetchSource(remote, id)
}
