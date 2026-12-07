import { isValidId } from "../protocol.ts"
import { remoteConfig, removeArtifact } from "../remote.ts"
import { deleteRecord } from "../store.ts"

export const deleteTool = {
  name: "artifact_delete",
  description: "Delete an existing artifact immediately.",
  input: {
    type: "object",
    properties: { id: { type: "string" } },
    required: ["id"],
    additionalProperties: false,
  },
  async execute(raw: unknown) {
    const { id } = raw as { id: string }
    if (!isValidId(id)) throw new Error("invalid artifact id")

    const deleted = deleteRecord(id)
    const remote = remoteConfig()
    if (!remote) return { content: JSON.stringify({ id, deleted }) }
    try {
      await removeArtifact(remote, id)
      return { content: JSON.stringify({ id, deleted, removedPublicly: true }) }
    } catch (error) {
      const warning = `public copy not removed: ${error instanceof Error ? error.message : String(error)}`
      return { content: JSON.stringify({ id, deleted, removedPublicly: false, warning }) }
    }
  },
} as const
