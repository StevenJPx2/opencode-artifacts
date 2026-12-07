import { jobState } from "../jobs.ts"
import { isValidId } from "../protocol.ts"
import { readRecord } from "../store.ts"

export const statusTool = {
  name: "artifact_status",
  description:
    'Check an artifact that artifact_publish or artifact_edit returned with status "generating". Once ready, the result matches theirs, with problems.',
  input: {
    type: "object",
    properties: { id: { type: "string" } },
    required: ["id"],
    additionalProperties: false,
  },
  async execute(raw: unknown) {
    const { id } = raw as { id: string }
    if (!isValidId(id)) throw new Error("invalid artifact id")
    const job = jobState(id)
    if (job?.status === "ready") return { content: JSON.stringify(job.result) }
    if (job) return { content: JSON.stringify({ id, ...job }) }
    const record = readRecord(id)
    if (!record) throw new Error("artifact not found or expired")
    // Published within the deadline (or in an earlier session): its result was already returned.
    return { content: JSON.stringify({ id, status: "ready", expiresAt: record.expiresAt }) }
  },
} as const
