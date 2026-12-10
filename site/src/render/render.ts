import { createMarkdownProcessor, type MarkdownHeading } from "@astrojs/markdown-remark"
import type { ImageUpload } from "../../../protocol.ts"
import { remarkExtensions, type Problem } from "./extension.ts"
import { EXTENSIONS } from "./extensions/index.ts"
import { addGalleries } from "./gallery.ts"
import { addLightboxes } from "./lightbox.ts"

export type RenderedBody = { body: string; headings: MarkdownHeading[]; problems: Problem[] }

// Markdown tables become a wrapper that scrolls on narrow screens.
function wrapTables(html: string): string {
  return html.replaceAll("<table>", '<div class="artifact-table"><table>').replaceAll("</table>", "</table></div>")
}

// Each heading links to itself: the whole heading is the link's hit area, and a dimmed # beside it
// shows on hover.
function linkHeadings(html: string): string {
  let depth = 0
  return html.replace(
    /<details[\s>]|<\/details>|<h([1-6]) id="([^"]+)">([\s\S]*?)<\/h\1>/g,
    (match: string, level: string | undefined, id: string, content: string) => {
      if (level === undefined) {
        depth = Math.max(0, depth + (match.startsWith("</") ? -1 : 1))
        return match
      }
      // Headings inside a disclosure stay plain: they're hidden while it's closed.
      if (depth > 0) return match
      return `<h${level} id="${id}">${content}<a class="artifact-heading-anchor" href="#${id}" aria-label="Link to this section">#</a></h${level}>`
    },
  )
}

// Renders an artifact's Markdown to the HTML inside <main>, with the same Markdown features as an
// Astro page (GFM, heading ids, smart quotes). Blocks that fail render as error boxes and are
// listed in problems; nothing here throws for bad Markdown.
export async function renderBody(markdown: string, images: Readonly<Record<string, ImageUpload>> = {}): Promise<RenderedBody> {
  const problems: Problem[] = []
  const processor = await createMarkdownProcessor({
    syntaxHighlight: false,
    remarkPlugins: [remarkExtensions(EXTENSIONS, problems, images)],
  })
  const { code, metadata } = await processor.render(markdown)
  return { body: linkHeadings(wrapTables(addLightboxes(addGalleries(code)))), headings: metadata.headings, problems }
}
