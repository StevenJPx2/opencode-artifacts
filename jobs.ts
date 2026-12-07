import { escapeHtml } from "./render/escape.ts"
import type { Problem } from "./render/extension.ts"
import { pushArtifact, remoteConfig, remoteUrl } from "./remote.ts"
import { artifactLinks, artifactResult, ensureHost } from "./runtime.ts"
import { writeRecord, type ArtifactRecord } from "./store.ts"

const DEFAULT_DEADLINE_MS = 3_000

// Publishes and edits wait this long; a slower one returns status "generating" and finishes in the background.
function deadlineMs(): number {
  const value = Number(process.env.OPENCODE_ARTIFACT_DEADLINE_MS)
  return Number.isFinite(value) && value >= 0 ? value : DEFAULT_DEADLINE_MS
}

type JobState = { status: "generating" } | { status: "ready"; result: Record<string, unknown> } | { status: "failed"; error: string }

// Only jobs that were deferred are tracked, in this OpenCode process.
const jobs = new Map<string, JobState>()

export function jobState(id: string): JobState | undefined {
  return jobs.get(id)
}

export type Built = { record: ArtifactRecord; problems: readonly Problem[] }

function statusPage(title: string, body: string, refresh: boolean): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${
    refresh ? '<meta http-equiv="refresh" content="2">' : ""
  }<title>${escapeHtml(title)}</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#282828;color:#ebdbb2;font:15px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;padding:1rem;box-sizing:border-box}p{max-width:40rem;overflow-wrap:anywhere}</style></head><body><p>${body}</p></body></html>`
}

// Shown at the artifact's URL (local and public) until the real page replaces it.
async function showPage(id: string, title: string, html: string, expiresAt: number): Promise<void> {
  const record: ArtifactRecord = { title, html, scriptHashes: [], expiresAt }
  writeRecord(id, record)
  const remote = remoteConfig()
  if (remote) await pushArtifact(remote, id, { html, scriptHashes: [], expiresAt }).catch(() => {})
}

type Options = {
  id: string
  // A new artifact gets a Generating… page; an edit keeps showing the previous version.
  placeholder?: { title: string; expiresAt: number }
}

export async function finishWithin({ id, placeholder }: Options, build: () => Promise<Built>): Promise<string> {
  const gate = { wait: Promise.resolve() }
  const task = (async () => {
    const { record, problems } = await build()
    await gate.wait
    writeRecord(id, record)
    return artifactResult(id, record, problems)
  })()

  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), deadlineMs())
  })
  const done = await Promise.race([task, late]).finally(() => clearTimeout(timer))
  if (done !== undefined) return done

  jobs.set(id, { status: "generating" })
  if (placeholder) {
    gate.wait = ensureHost().then(() =>
      showPage(
        id,
        placeholder.title,
        statusPage(placeholder.title, "Generating " + escapeHtml(placeholder.title) + "…", true),
        placeholder.expiresAt,
      ),
    )
  }
  task.then(
    (result) => jobs.set(id, { status: "ready", result: JSON.parse(result) as Record<string, unknown> }),
    async (error: unknown) => {
      const message = error instanceof Error ? error.message : String(error)
      jobs.set(id, { status: "failed", error: message })
      if (placeholder) {
        await gate.wait.catch(() => {})
        await showPage(
          id,
          placeholder.title,
          statusPage(placeholder.title, "This artifact failed to render: " + escapeHtml(message), false),
          placeholder.expiresAt,
        )
      }
    },
  )
  await gate.wait.catch(() => {})

  const remote = remoteConfig()
  return JSON.stringify({
    id,
    status: "generating",
    ...(remote && !process.env.OPENCODE_ARTIFACT_LOCAL_BASE_URL ? { url: remoteUrl(remote, id) } : {}),
    localUrl: artifactLinks(id).localUrl,
    message: placeholder
      ? "Still rendering; the page shows Generating… until it is ready. Call artifact_status with this id for the result and problems."
      : "Still rendering; the previous version stays up until the new one is ready. Call artifact_status with this id for the result and problems.",
  })
}
