import { existsSync, readFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"
import { gzipSync } from "node:zlib"
import type { PublishRequest } from "./protocol.ts"

const ARTIFACT_HOST = "at.stjhn.xyz"

const REQUEST_TIMEOUT_MS = 10_000

// Publishing through the Worker is on when its write token file exists.
export type Remote = { baseUrl: string; token: string }

function workerTokenFile(): string {
  const configHome = process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config")
  return process.env.OPENCODE_ARTIFACT_WORKER_TOKEN_FILE ?? join(configHome, "opencode", "artifacts", "worker-token")
}

export function remoteConfig(): Remote | undefined {
  const path = workerTokenFile()
  if (!existsSync(path)) return undefined
  const token = readFileSync(path, "utf8").trim()
  if (!token) return undefined
  const baseUrl = (process.env.OPENCODE_ARTIFACT_WORKER_URL ?? `https://${ARTIFACT_HOST}`).replace(/\/+$/, "")
  return { baseUrl, token }
}

export function remoteUrl(remote: Remote, id: string): string {
  return `${remote.baseUrl}/${id}`
}

async function send(remote: Remote, id: string, init: RequestInit): Promise<void> {
  const headers = new Headers(init.headers)
  headers.set("Authorization", `Bearer ${remote.token}`)
  const response = await fetch(remoteUrl(remote, id), {
    ...init,
    headers,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`artifact Worker answered ${response.status} ${await response.text()}`.trim())
}

export function pushArtifact(remote: Remote, id: string, request: PublishRequest): Promise<void> {
  return send(remote, id, {
    method: "PUT",
    headers: { "Content-Type": "application/json", "Content-Encoding": "gzip" },
    body: gzipSync(JSON.stringify(request)),
  })
}

export function removeArtifact(remote: Remote, id: string): Promise<void> {
  return send(remote, id, { method: "DELETE" })
}
