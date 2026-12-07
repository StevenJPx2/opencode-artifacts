import { spawn } from "node:child_process"
import { fileURLToPath } from "node:url"
import { THEME_NAMES } from "./render/theme.ts"
import { pushArtifact, remoteConfig, remoteUrl } from "./remote.ts"
import { HEALTH_SERVICE, LOCAL_ARTIFACT_PATH, configuredPort, localArtifactUrl, publicArtifactUrl } from "./server.ts"
import type { Problem } from "./render/extension.ts"
import type { ArtifactRecord } from "./store.ts"

const hostPath = fileURLToPath(new URL("./host.ts", import.meta.url))
const PROBE_ATTEMPTS = 5
const PROBE_RETRY_MS = 1_000
const PROBE_TIMEOUT_MS = 5_000
let hostStarting: Promise<void> | undefined

async function hostIsReady(port: number): Promise<boolean> {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/health`, {
      signal: AbortSignal.timeout(1_000),
    })
    if (!response.ok) return false
    const body = await response.json()
    return typeof body === "object" && body !== null && body.service === HEALTH_SERVICE
  } catch {
    return false
  }
}

async function ensureHost(): Promise<void> {
  const port = configuredPort()
  if (await hostIsReady(port)) return
  if (hostStarting) return hostStarting

  hostStarting = (async () => {
    const child = spawn("bun", ["run", hostPath], {
      detached: true,
      stdio: "ignore",
      env: { ...process.env, OPENCODE_ARTIFACT_PORT: String(port) },
    })
    child.on("error", () => {})
    child.on("exit", () => {})
    child.unref()

    for (let attempt = 0; attempt < 50; attempt++) {
      if (await hostIsReady(port)) return
      await Bun.sleep(100)
    }

    throw new Error(`artifact host did not start on 127.0.0.1:${port}`)
  })().finally(() => {
    hostStarting = undefined
  })

  return hostStarting
}

async function publicUrlRespondsWith(url: string, html: string): Promise<boolean> {
  for (let attempt = 0; attempt < PROBE_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) })
      if (response.status === 200 && (await response.text()) === html) return true
    } catch {
      // tunnel may still be establishing; retry briefly
    }
    await Bun.sleep(PROBE_RETRY_MS)
  }
  return false
}

type PublicResult = { url: string; via: "worker" | "tunnel" } | { warning: string }

// The Worker serves from KV, so an accepted write is enough; tunnel mode must probe the live page.
async function publishPublicly(id: string, record: ArtifactRecord): Promise<PublicResult> {
  const remote = remoteConfig()
  if (remote) {
    try {
      await pushArtifact(remote, id, { html: record.html, scriptHashes: record.scriptHashes ?? [], expiresAt: record.expiresAt })
      return { url: remoteUrl(remote, id), via: "worker" }
    } catch (error) {
      return {
        warning: `Artifact Worker rejected the upload (${error instanceof Error ? error.message : String(error)}); artifact is available via localUrl only.`,
      }
    }
  }
  if (await publicUrlRespondsWith(publicArtifactUrl(id), record.html)) return { url: publicArtifactUrl(id), via: "tunnel" }
  return { warning: "Public tunnel not reachable (token file missing or tunnel down); artifact is available via localUrl only." }
}

// problems lists blocks that rendered as error boxes; the page still published.
export async function artifactResult(id: string, record: ArtifactRecord, problems: readonly Problem[]): Promise<string> {
  await ensureHost()

  const localBaseUrl = process.env.OPENCODE_ARTIFACT_LOCAL_BASE_URL?.replace(/\/+$/, "")
  const localUrl = localBaseUrl ? `${localBaseUrl}${LOCAL_ARTIFACT_PATH}/${id}` : localArtifactUrl(id, configuredPort())
  const published = localBaseUrl ? undefined : await publishPublicly(id, record)

  return JSON.stringify({
    ...(published && "url" in published ? { url: published.url, publishedVia: published.via } : {}),
    localUrl,
    expiresAt: record.expiresAt,
    problems,
    tunnelConfigured: published !== undefined && "url" in published,
    ...(published && "warning" in published ? { warning: published.warning } : {}),
  })
}

export const contentProps = {
  file: { type: "string", description: "Path to a .md file" },
  markdown: { type: "string" },
  theme: { type: "string", enum: THEME_NAMES },
} as const
