// The contract shared by the plugin, the local host and the Cloudflare Worker. Keep it free of
// Node and Bun APIs: the Worker bundles this file too.

export const ID_LENGTH = 6
export const ID_HEX = `[0-9a-f]{${ID_LENGTH}}`
export const ID_PATTERN = new RegExp(`^${ID_HEX}$`)
export const MAX_HTML_BYTES = 500_000

export function isValidId(value: unknown): value is string {
  return typeof value === "string" && ID_PATTERN.test(value)
}

// Body of PUT /<id> on the Worker. expiresAt is epoch milliseconds.
export type PublishRequest = { html: string; allowScripts: boolean; expiresAt: number }

export function htmlBytes(html: string): number {
  return new TextEncoder().encode(html).byteLength
}

export function isPublishRequest(value: unknown): value is PublishRequest {
  if (typeof value !== "object" || value === null) return false
  const { html, allowScripts, expiresAt } = value as Record<string, unknown>
  return (
    typeof html === "string" &&
    htmlBytes(html) >= 1 &&
    htmlBytes(html) <= MAX_HTML_BYTES &&
    typeof allowScripts === "boolean" &&
    typeof expiresAt === "number" &&
    Number.isFinite(expiresAt)
  )
}

// Only raw HTML bodies may run scripts; rendered Markdown never needs them.
export function securityHeaders(allowScripts = false): Headers {
  const scripts = allowScripts ? "'unsafe-inline' https:" : "'none'"
  const connect = allowScripts ? "https:" : "'none'"
  return new Headers({
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": `default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; script-src ${scripts}; connect-src ${connect}; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
  })
}
