import { collectImages } from "../images.ts"
import { isValidId } from "../protocol.ts"
import { currentSource, pushArtifact, remember, remoteConfig, remoteUrl } from "../remote.ts"
import { chooseMarkdown, contentProps, expiresAfter, type ArtifactContent } from "./content.ts"
import { checkTitle } from "./publish.ts"

type Patch = { search: string; replace: string }

type EditArgs = ArtifactContent & { id: string; title?: string; ttlMinutes?: number; patch?: Patch }

function replaceFirst(value: string, search: string, replacement: string): string {
  const index = value.indexOf(search)
  if (index === -1) throw new Error("patch search text not found")
  return value.slice(0, index) + replacement + value.slice(index + search.length)
}

export const editTool = {
  name: "artifact_edit",
  description:
    "Edit an existing artifact while keeping its URL and ID: new markdown or .md file, a patch (first exact match of search is replaced in the Markdown), title, theme, view or ttlMinutes.",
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
    const { id, title, ttlMinutes, patch, theme, view, ...content } = raw as EditArgs
    if (!isValidId(id)) throw new Error("invalid artifact id")
    const hasContent = content.file !== undefined || content.markdown !== undefined
    if (patch !== undefined && hasContent) throw new Error("provide either patch or file/markdown, not both")
    if (
      title === undefined &&
      ttlMinutes === undefined &&
      theme === undefined &&
      view === undefined &&
      !hasContent &&
      patch === undefined
    ) {
      throw new Error("provide a title, file, markdown, theme, view, patch, or ttlMinutes change")
    }

    const remote = remoteConfig()
    const current = await currentSource(remote, id)
    const nextTitle = title ?? current.title
    checkTitle(nextTitle)
    const markdown = patch ? replaceFirst(current.markdown, patch.search, patch.replace) : chooseMarkdown(content, current.markdown)
    const expiresAt = ttlMinutes === undefined ? current.expiresAt : expiresAfter(ttlMinutes)
    const request = {
      title: nextTitle,
      markdown,
      theme: theme ?? current.theme,
      view: view ?? current.view,
      expiresAt,
      images: collectImages(markdown),
      publishedAt: current.publishedAt,
    }
    const { problems } = await pushArtifact(remote, id, request)
    remember(id, request)
    return { content: JSON.stringify({ id, url: remoteUrl(remote, id), expiresAt, problems }) }
  },
} as const
