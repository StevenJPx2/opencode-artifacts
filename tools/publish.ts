import { composeContent, type ArtifactContent } from "../render/document.ts"
import { artifactResult, contentProps } from "../runtime.ts"
import { DEFAULT_TTL_MINUTES, createId, validateInput, writeRecord, type ArtifactRecord } from "../store.ts"

type PublishArgs = ArtifactContent & { title: string; ttlMinutes?: number }

export const publishTool = {
  name: "artifact_publish",
  description:
    "Publish a Markdown artifact (a markdown string or a .md file) as a styled web page. Markdown supports mermaid fences for diagrams and charts (pie, xychart-beta, sankey, radar and more). theme picks the starting palette. The result's problems lists blocks that failed to render (line, block, message); fix them with artifact_edit. Load the artifacts skill for the full authoring guide.",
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
    const composed = await composeContent(content, {}, title)
    validateInput(title, composed.html, ttlMinutes)

    const id = createId()
    const expiresAt = Date.now() + ttlMinutes * 60_000
    const record: ArtifactRecord = {
      title,
      html: composed.html,
      scriptHashes: composed.scriptHashes,
      markdown: composed.markdown,
      theme: composed.theme,
      expiresAt,
    }
    writeRecord(id, record)
    return { content: await artifactResult(id, record, composed.problems) }
  },
} as const
