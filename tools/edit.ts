import { composeContent, type ArtifactContent, type ComposedContent, type Source } from "../render/document.ts"
import { isValidId } from "../protocol.ts"
import {
  DEFAULT_TTL_MINUTES,
  readRecord,
  recordSource,
  sourceFields,
  validateInput,
  writeRecord,
  type ArtifactRecord,
} from "../store.ts"
import { artifactResult, contentProps } from "../runtime.ts"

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

  return `${value.slice(0, index)}${replacement}${value.slice(index + search.length)}`
}

function patchSource(source: Source, patch: Patch): Source {
  return "markdown" in source
    ? { markdown: replaceFirst(source.markdown, patch.search, patch.replace) }
    : { body: replaceFirst(source.body, patch.search, patch.replace) }
}

// Records from before sources were stored only have html; those can still be patched but not re-rendered.
async function nextContent(
  current: ArtifactRecord,
  content: ArtifactContent,
  patch: Patch | undefined,
  title: string,
): Promise<ComposedContent | { html: string }> {
  const source = recordSource(current)
  const prior = { source, styles: current.styles, theme: current.theme }
  if (patch === undefined) {
    return source || Object.values(content).some((value) => value !== undefined) ? composeContent(content, prior, title) : { html: current.html }
  }
  if (!source) return { html: replaceFirst(current.html, patch.search, patch.replace) }
  return composeContent(sourceFields(patchSource(source, patch)), prior, title)
}

export const editTool = {
  name: "artifact_edit",
  description: "Edit an existing artifact while keeping its URL and ID.",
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

    const current = readRecord(id)
    if (!current) throw new Error("artifact not found or expired")
    const hasContent = Object.values(content).some((value) => value !== undefined)
    if (patch !== undefined && hasContent) {
      throw new Error("provide either patch or file/markdown/body/styles/theme, not both")
    }
    if (title === undefined && ttlMinutes === undefined && !hasContent && patch === undefined) {
      throw new Error("provide a title, file, markdown, body, styles, theme, patch, or ttlMinutes change")
    }

    const nextTitle = title ?? current.title
    const next = await nextContent(current, content, patch, nextTitle)
    validateInput(nextTitle, next.html, ttlMinutes ?? DEFAULT_TTL_MINUTES)

    const expiresAt = ttlMinutes === undefined ? current.expiresAt : Date.now() + ttlMinutes * 60_000
    const record: ArtifactRecord = "source" in next
      ? { title: nextTitle, html: next.html, ...sourceFields(next.source), styles: next.styles, theme: next.theme, expiresAt }
      : { ...current, title: nextTitle, html: next.html, expiresAt }
    writeRecord(id, record)
    return { content: await artifactResult(id, record) }
  },
} as const
