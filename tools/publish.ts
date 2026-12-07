import { composeContent, type ArtifactContent } from "../render/document.ts"
import { finishWithin } from "../jobs.ts"
import { contentProps } from "../runtime.ts"
import { DEFAULT_TTL_MINUTES, createId, validateInput, type ArtifactRecord } from "../store.ts"

type PublishArgs = ArtifactContent & { title: string; ttlMinutes?: number }

export const publishTool = {
  name: "artifact_publish",
  description:
    "Publish a Markdown artifact (a markdown string or a .md file) as a styled web page. Markdown supports mermaid fences for diagrams and charts (pie, xychart-beta, sankey, radar and more). theme picks the starting palette. The result's problems lists blocks that failed to render (line, block, message); fix them with artifact_edit. A slow render returns status generating with the URL; artifact_status gives the final result. Load the artifacts skill for the full authoring guide.",
  input: {
    type: "object",
    properties: {
      title: { type: "string" },
      ...contentProps,
      ttlMinutes: { type: "integer", minimum: 1 },
    },
    required: ["title"],
    additionalProperties: false,
  },
  async execute(raw: unknown) {
    const { title, ttlMinutes = DEFAULT_TTL_MINUTES, ...content } = raw as PublishArgs
    // Title and TTL fail fast, before any deferral; the size is checked again once built.
    validateInput(title, " ", ttlMinutes)
    const id = createId()
    const expiresAt = Date.now() + ttlMinutes * 60_000
    const content_ = await finishWithin({ id, placeholder: { title, expiresAt } }, async () => {
      const composed = await composeContent(content, {}, title)
      validateInput(title, composed.html, ttlMinutes)
      const record: ArtifactRecord = {
        title,
        html: composed.html,
        scriptHashes: composed.scriptHashes,
        markdown: composed.markdown,
        theme: composed.theme,
        expiresAt,
      }
      return { record, problems: composed.problems }
    })
    return { content: content_ }
  },
} as const
