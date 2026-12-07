import { collectImages } from "../images.ts"
import { ID_LENGTH, MAX_TITLE_CHARS } from "../protocol.ts"
import { ArtifactExists, pushArtifact, remoteConfig, remoteUrl } from "../remote.ts"
import { DEFAULT_TTL_MINUTES, chooseMarkdown, contentProps, expiresAfter, type ArtifactContent } from "./content.ts"

type PublishArgs = ArtifactContent & { title: string; ttlMinutes?: number }

const ID_ATTEMPTS = 3

function createId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(ID_LENGTH / 2))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")
}

export function checkTitle(title: string): void {
  if (title.length < 1 || title.length > MAX_TITLE_CHARS) throw new Error("title must be 1.." + MAX_TITLE_CHARS + " characters")
}

export const publishTool = {
  name: "artifact_publish",
  description:
    "Publish a Markdown artifact (a markdown string or a .md file) as a styled web page. Markdown supports mermaid fences for diagrams and charts (pie, xychart-beta, sankey, radar and more) and local images by absolute path. theme picks the starting palette. The result's problems lists blocks that failed to render (line, block, message); fix them with artifact_edit. Load the artifacts skill for the full authoring guide.",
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
    const { title, ttlMinutes = DEFAULT_TTL_MINUTES, theme, ...content } = raw as PublishArgs
    checkTitle(title)
    const expiresAt = expiresAfter(ttlMinutes)
    const markdown = chooseMarkdown(content)
    const request = { title, markdown, theme, expiresAt, images: collectImages(markdown) }
    const remote = remoteConfig()
    // A random id can collide with a live artifact; the Worker refuses and another id is tried.
    for (let attempt = 1; ; attempt++) {
      const id = createId()
      try {
        const { problems } = await pushArtifact(remote, id, request, true)
        return { content: JSON.stringify({ id, url: remoteUrl(remote, id), expiresAt, problems }) }
      } catch (error) {
        if (!(error instanceof ArtifactExists) || attempt >= ID_ATTEMPTS) throw error
      }
    }
  },
} as const
