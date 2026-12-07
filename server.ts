import { ID_HEX, readRecord } from "./store.ts"

export const DEFAULT_PORT = 41783
export const ARTIFACT_HOST = "at.stjhn.xyz"
export const HEALTH_SERVICE = "opencode-artifacts"
export const LOCAL_ARTIFACT_PATH = "/__artifact"

export type Route =
  | { kind: "health" }
  | { kind: "artifact"; id: string }
  | { kind: "not-found" }

const LOCAL_ROUTE = new RegExp(`^${LOCAL_ARTIFACT_PATH}/(${ID_HEX})$`)
const PUBLIC_ROUTE = new RegExp(`^/(${ID_HEX})$`)

export function configuredPort(): number {
  return Number(process.env.OPENCODE_ARTIFACT_PORT ?? DEFAULT_PORT)
}

export function routeRequest(host: string, pathname: string): Route {
  const hostname = host.toLowerCase().replace(/:\d+$/, "")
  const isLocalhost = hostname === "localhost" || hostname === "127.0.0.1"

  if (isLocalhost && pathname === "/health") return { kind: "health" }

  const id = isLocalhost
    ? pathname.match(LOCAL_ROUTE)?.[1]
    : hostname === ARTIFACT_HOST
      ? pathname.match(PUBLIC_ROUTE)?.[1]
      : undefined
  return id ? { kind: "artifact", id } : { kind: "not-found" }
}

export function localArtifactUrl(id: string, port = DEFAULT_PORT): string {
  return `http://127.0.0.1:${port}${LOCAL_ARTIFACT_PATH}/${id}`
}

export function publicArtifactUrl(id: string): string {
  return `https://${ARTIFACT_HOST}/${id}`
}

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

export function handleRequest(request: Request): Response {
  const url = new URL(request.url)
  const route = routeRequest(request.headers.get("host") ?? url.hostname, url.pathname)

  if (route.kind === "health") return Response.json({ service: HEALTH_SERVICE })
  if (route.kind === "not-found") return new Response("Not found", { status: 404 })

  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } })
  }

  const record = readRecord(route.id)
  if (!record) return new Response("Not found", { status: 404 })

  // Only raw HTML bodies may run scripts; rendered Markdown never needs them.
  const headers = securityHeaders(record.body !== undefined)
  return new Response(request.method === "HEAD" ? null : record.html, { headers })
}

export function startServer(port = configuredPort()) {
  return Bun.serve({ hostname: "127.0.0.1", port, fetch: handleRequest })
}
