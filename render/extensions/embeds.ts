import { escapeHtml } from "../escape.ts"
import type { Extension } from "../extension.ts"

// Pages allow no frames, plugins or Markdown scripts (see protocol.ts securityHeaders), so these
// would show as an empty box or do nothing. They become a visible notice and a reported problem.
const BLOCKED = /<(script|iframe|frame|embed|object)\b/i

export const embeds: Extension = {
  name: "embeds",
  html(value, ctx) {
    const tag = BLOCKED.exec(value)?.[1]?.toLowerCase()
    if (!tag) return undefined
    const id = ctx.nextId("embed")
    const message = "<" + tag + "> is not allowed in artifacts and was removed"
    ctx.report(message, id)
    return `<p id="${id}" class="artifact-embed-error artifact-error" role="alert">${escapeHtml(message)}</p>`
  },
}
