import { composeContent, type ArtifactContent } from "../render/document.ts"
import { isValidId } from "../protocol.ts"
import { finishWithin, jobState } from "../jobs.ts"
import { contentProps } from "../runtime.ts"
import { DEFAULT_TTL_MINUTES, readRecord, validateInput, type ArtifactRecord } from "../store.ts"

type Patch = { search: string; replace: string }

type EditArgs = ArtifactContent & {
  id: string
  title?: string
  ttlMinutes?: number
  patch?: Patch
}

export function replaceFirst(value: string, search: string, replacement: string): string {
  const index = value.indexOf(search)
  if (index === -1) throw new Error("patch search text not found")

  return value.slice(0, index) + replacement + value.slice(index + search.length)
}

export const editTool = {
  name: "artifact_edit",
  description:
    "Edit an existing artifact while keeping its URL and ID: new markdown or .md file, a patch (first exact match of search is replaced in the Markdown), title, theme or ttlMinutes.",
  input: {
    type: "object",
    properties: {
      id: { type: "string" },
      title: { type: "string" },
      ...contentProps,
      ttlMinutes: { type: "integer", minimum: 1 },
      patch: {
        type: "object",
        properties: { search: { type: "string", minLength: 1 }, replace: { type: "string" } },
        required: ["search", "replace"],
        additionalProperties: false,
      },
    },
    required: ["id"],
    additionalProperties: false,
  },
  async execute(raw: unknown) {
    const { id, title, ttlMinutes, patch, ...content } = raw as EditArgs
    if (!isValidId(id)) throw new Error("invalid artifact id")

    if (jobState(id)?.status === "generating")
      throw new Error("artifact is still generating; call artifact_status and edit once it is ready")
    const current = readRecord(id)
    if (!current) throw new Error("artifact not found or expired")
    // Artifacts published as HTML before Markdown became the only format stay served until they expire.
    if (current.markdown === undefined)
      throw new Error("this artifact was published as HTML and can no longer be edited; publish a new Markdown artifact instead")

    const hasContent = Object.values(content).some((value) => value !== undefined)
    if (patch !== undefined && hasContent) throw new Error("provide either patch or file/markdown/theme, not both")
    if (title === undefined && ttlMinutes === undefined && !hasContent && patch === undefined) {
      throw new Error("provide a title, file, markdown, theme, patch, or ttlMinutes change")
    }

    const nextTitle = title ?? current.title
    const markdown = patch ? replaceFirst(current.markdown, patch.search, patch.replace) : undefined
    validateInput(nextTitle, " ", ttlMinutes ?? DEFAULT_TTL_MINUTES)
    const result = await finishWithin({ id }, async () => {
      const next = await composeContent(
        markdown !== undefined ? { markdown } : content,
        { markdown: current.markdown, theme: current.theme },
        nextTitle,
      )
      validateInput(nextTitle, next.html, ttlMinutes ?? DEFAULT_TTL_MINUTES)
      const expiresAt = ttlMinutes === undefined ? current.expiresAt : Date.now() + ttlMinutes * 60_000
      const record: ArtifactRecord = {
        title: nextTitle,
        html: next.html,
        scriptHashes: next.scriptHashes,
        markdown: next.markdown,
        theme: next.theme,
        expiresAt,
      }
      return { record, problems: next.problems }
    })
    return { content: result }
  },
} as const
