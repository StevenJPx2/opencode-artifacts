import { composeContent, type ArtifactContent } from "../render/document.ts"
import { DEFAULT_TTL_MINUTES, createId, sourceFields, validateInput, writeRecord, type ArtifactRecord } from "../store.ts"
import { artifactResult, contentProps } from "../runtime.ts"

type PublishArgs = ArtifactContent & { title: string; ttlMinutes?: number }

export const publishTool = {
  name: "artifact_publish",
  description:
    "Publish an artifact from a Markdown string/file (preferred) or an HTML body string/file. Markdown supports ```mermaid diagrams and ```chart blocks (Vega-Lite JSON with inline data.values), rendered to static SVG. Use an HTML body only for interactive content. theme picks the palette (gruvbox follows the reader's light/dark setting); styles replaces the built-in stylesheet.",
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
      ...sourceFields(composed.source),
      styles: composed.styles,
      theme: composed.theme,
      expiresAt,
    }
    writeRecord(id, record)
    return { content: await artifactResult(id, record) }
  },
} as const
