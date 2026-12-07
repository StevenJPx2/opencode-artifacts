// The contract shared by the plugin, the local host and the Cloudflare Worker. Keep it free of
// Node and Bun APIs: the Worker bundles this file too.

export const ID_LENGTH = 6
export const ID_HEX = `[0-9a-f]{${ID_LENGTH}}`
const ID_PATTERN = new RegExp(`^${ID_HEX}$`)
export const MAX_HTML_BYTES = 2_000_000

export function isValidId(value: unknown): value is string {
  return typeof value === "string" && ID_PATTERN.test(value)
}

// Body of PUT /<id> on the Worker. expiresAt is epoch milliseconds. scriptHashes are the CSP
// sources ("sha256-…") of the page's own inline scripts; no other script may run.
export type PublishRequest = { html: string; scriptHashes: string[]; expiresAt: number }

const MAX_SCRIPT_HASHES = 8
const SCRIPT_HASH = /^sha256-[A-Za-z0-9+/]{43}=$/

export function isScriptHashes(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.length <= MAX_SCRIPT_HASHES && value.every((hash) => typeof hash === "string" && SCRIPT_HASH.test(hash))
  )
}

export function htmlBytes(html: string): number {
  return new TextEncoder().encode(html).byteLength
}

export function isPublishRequest(value: unknown): value is PublishRequest {
  if (typeof value !== "object" || value === null) return false
  const { html, scriptHashes, expiresAt } = value as Record<string, unknown>
  return (
    typeof html === "string" &&
    htmlBytes(html) >= 1 &&
    htmlBytes(html) <= MAX_HTML_BYTES &&
    isScriptHashes(scriptHashes) &&
    typeof expiresAt === "number" &&
    Number.isFinite(expiresAt)
  )
}

// Only the listed inline scripts run, and pages make no network requests.
export function securityHeaders(scriptHashes: readonly string[] = []): Headers {
  const scripts = scriptHashes.length === 0 ? "'none'" : scriptHashes.map((hash) => "'" + hash + "'").join(" ")
  return new Headers({
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": `default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; script-src ${scripts}; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
  })
}
