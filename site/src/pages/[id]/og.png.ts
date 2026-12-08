import type { APIRoute } from "astro"
import { env } from "cloudflare:workers"
import { cache, GoogleFont, ImageResponse } from "cf-workers-og/html"
import { isValidId } from "../../../../protocol.ts"
import { loadForView } from "../../artifacts.ts"
import { cardHtml, describeBody } from "../../og.ts"
import { isThemeName, resolveTheme } from "../../render/theme.ts"

// The link-preview image of a page. Its URL carries the page's update time, so caches can keep it.
export const GET: APIRoute = async ({ params, url, locals }) => {
  const { cfContext } = locals as { cfContext: ExecutionContext }
  const { id } = params
  if (!isValidId(id)) return new Response("Not found", { status: 404 })
  const view = await loadForView(env.ARTIFACTS, id, (work) => cfContext.waitUntil(work))
  if (view?.kind !== "page") return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } })
  const { artifact } = view
  const { family } = resolveTheme(artifact.theme !== undefined && isThemeName(artifact.theme) ? artifact.theme : undefined)
  cache.setExecutionContext(cfContext)
  return ImageResponse.create(cardHtml(family, artifact.title, describeBody(artifact.body), artifact.dates, url.host), {
    width: 1200,
    height: 630,
    fonts: [new GoogleFont("JetBrains Mono", { weight: 400 }), new GoogleFont("JetBrains Mono", { weight: 700 })],
    headers: { "Cache-Control": "public, max-age=86400", "X-Robots-Tag": "noindex" },
  })
}
