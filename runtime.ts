import { spawn } from "node:child_process"
import { fileURLToPath } from "node:url"
import { THEME_NAMES } from "./render/theme.ts"
import { pushArtifact, remoteConfig, remoteUrl } from "./remote.ts"
import { HEALTH_SERVICE, LOCAL_ARTIFACT_PATH, configuredPort, localArtifactUrl } from "./server.ts"
import type { Problem } from "./render/extension.ts"
import type { ArtifactRecord } from "./store.ts"

const hostPath = fileURLToPath(new URL("./host.ts", import.meta.url))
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

export async function ensureHost(): Promise<void> {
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

type PublicResult = { url: string } | { warning: string }

// The Worker serves from KV, so an accepted write is enough.
async function publishPublicly(id: string, record: ArtifactRecord): Promise<PublicResult> {
  const remote = remoteConfig()
  if (remote) {
    try {
      await pushArtifact(remote, id, { html: record.html, scriptHashes: record.scriptHashes ?? [], expiresAt: record.expiresAt })
      return { url: remoteUrl(remote, id) }
    } catch (error) {
      return {
        warning: `Artifact Worker rejected the upload (${error instanceof Error ? error.message : String(error)}); artifact is available via localUrl only.`,
      }
    }
  }
  return { warning: "No Worker token (~/.config/opencode/artifacts/worker-token); artifact is available via localUrl only." }
}

// OPENCODE_ARTIFACT_LOCAL_BASE_URL (tests) serves from a given local host and skips the Worker.
export function artifactLinks(id: string): { localUrl: string; localOnly: boolean } {
  const localBaseUrl = process.env.OPENCODE_ARTIFACT_LOCAL_BASE_URL?.replace(/\/+$/, "")
  return {
    localUrl: localBaseUrl ? `${localBaseUrl}${LOCAL_ARTIFACT_PATH}/${id}` : localArtifactUrl(id, configuredPort()),
    localOnly: localBaseUrl !== undefined,
  }
}

// problems lists blocks that rendered as error boxes; the page still published.
export async function artifactResult(id: string, record: ArtifactRecord, problems: readonly Problem[]): Promise<string> {
  await ensureHost()

  const { localUrl, localOnly } = artifactLinks(id)
  const published = localOnly ? undefined : await publishPublicly(id, record)

  return JSON.stringify({
    id,
    status: "ready",
    ...(published && "url" in published ? { url: published.url } : {}),
    localUrl,
    expiresAt: record.expiresAt,
    problems,
    ...(published && "warning" in published ? { warning: published.warning } : {}),
  })
}

export const contentProps = {
  file: { type: "string", description: "Path to a .md file" },
  markdown: { type: "string" },
  theme: { type: "string", enum: THEME_NAMES },
} as const
