import { inject } from "vite-plus/test"
import { collectImages } from "../../images.ts"
import type { Problem, PublishResponse } from "../../protocol.ts"
import { TEST_TOKEN } from "./worker-setup.ts"

export type Presentation = { title?: string; theme?: string; view?: string; id?: string; publishedAt?: number }
export type PublishedPage = { url: string; html: string; problems: Problem[] }

let next = 0

// Publishes Markdown to the Worker started by worker-setup.ts and returns the page it serves.
export async function publish(markdown: string, presentation: Presentation = {}): Promise<PublishedPage> {
  const base = inject("workerUrl")
  const id = presentation.id ?? (process.pid.toString(16) + (next++).toString(16).padStart(3, "0")).slice(-6).padStart(6, "0")
  const url = base + "/" + id
  const response = await fetch(url, {
    method: "PUT",
    headers: { Authorization: "Bearer " + TEST_TOKEN, "Content-Type": "application/json" },
    body: JSON.stringify({
      title: presentation.title ?? "Artifact",
      theme: presentation.theme,
      view: presentation.view,
      markdown,
      expiresAt: Date.now() + 3_600_000,
      images: collectImages(markdown),
      publishedAt: presentation.publishedAt,
    }),
  })
  if (!response.ok) throw new Error("publish failed: " + response.status + " " + (await response.text()))
  const { problems } = (await response.json()) as PublishResponse
  return { url, html: await (await fetch(url)).text(), problems }
}

// The page with a <base> pointing at the Worker, for srcdoc frames that cannot load /_astro otherwise.
export async function renderStandalone(markdown: string, presentation?: Presentation): Promise<string> {
  return (await renderMarkdown(markdown, presentation)).replace("<head>", '<head><base href="' + inject("workerUrl") + '/">')
}

export async function renderMarkdown(markdown: string, presentation?: Presentation): Promise<string> {
  return (await publish(markdown, presentation)).html
}
