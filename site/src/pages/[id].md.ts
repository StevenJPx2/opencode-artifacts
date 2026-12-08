import type { APIRoute } from "astro"
import { env } from "cloudflare:workers"
import { isValidId } from "../../../protocol.ts"
import { loadForView } from "../artifacts.ts"

// The Markdown a page was published from, for agents and other readers that prefer it to HTML.
export const GET: APIRoute = async ({ params, locals }) => {
  const { cfContext } = locals as { cfContext: ExecutionContext }
  const { id } = params
  if (!isValidId(id)) return new Response("Not found", { status: 404 })
  const view = await loadForView(env.ARTIFACTS, id, (work) => cfContext.waitUntil(work))
  if (view?.kind !== "page") return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } })
  const { title, markdown } = view.artifact
  return new Response(markdown, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `inline; filename="${id}.md"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
      "Access-Control-Allow-Origin": "*",
      Link: `</${id}>; rel="canonical"`,
      "X-Artifact-Title": encodeURIComponent(title),
    },
  })
}
