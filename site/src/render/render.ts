import { createMarkdownProcessor, type MarkdownHeading } from "@astrojs/markdown-remark"
import type { ImageUpload } from "../../../protocol.ts"
import { remarkExtensions, type Problem } from "./extension.ts"
import { EXTENSIONS } from "./extensions/index.ts"
import { addLightboxes } from "./lightbox.ts"

export type RenderedBody = { body: string; headings: MarkdownHeading[]; problems: Problem[] }

// Markdown tables become a wrapper that scrolls on narrow screens.
function wrapTables(html: string): string {
  return html.replaceAll("<table>", '<div class="artifact-table"><table>').replaceAll("</table>", "</table></div>")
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
  return { body: wrapTables(addLightboxes(code)), headings: metadata.headings, problems }
}
