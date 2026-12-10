// Groups expandable figures (images and diagrams marked data-zoom) that sit next to each other.
// - Images written with nothing between them (one paragraph, only spaces or line breaks) become a
//   carousel on the page: <div class="artifact-carousel">.
// - Figures and carousels separated only by blank lines stay stacked on the page.
// - In a table, the figures of one row.
// Either way, two or more adjacent figures share data-gallery="gN", and the expanded view
// (src/chrome/lightbox.ts) pages through them with arrows and thumbnails.
// The Markdown processor has already lifted figures out of their paragraphs, leaving empty <p></p>
// around them, so images of one paragraph are the figures with only whitespace between them.
const FIGURE = /<figure [^>]*\bdata-zoom(?:="")?>[\s\S]*?<\/figure>/g
const SLOT = /\ue000(\d+)\ue000/g
const IMAGES = /\ue001\d+\ue000(?:(?:\s|<br\s*\/?>)*\ue001\d+\ue000)+/g
const RUN = /(?:(?:\ue000\d+\ue000|<div class="artifact-carousel">[\s\ue000\d]*<\/div>)\s*)+/g

export function addGalleries(html: string): string {
  const figures: string[] = []
  // Image slots start with \ue001 until carousels are found, so diagrams never join one.
  let text = html.replace(
    FIGURE,
    (figure) => (figure.includes('class="artifact-image"') ? "\ue001" : "\ue000") + (figures.push(figure) - 1) + "\ue000",
  )
  if (figures.length < 2) return html
  text = text
    .replace(
      IMAGES,
      (slots) => '<div class="artifact-carousel">' + slots.replace(/<br\s*\/?>/g, "").replaceAll("\ue001", "\ue000") + "</div>",
    )
    .replaceAll("\ue001", "\ue000")
    .replace(/<p>\s*<\/p>/g, "")
  const gallery = new Map<number, string>()
  let count = 0
  for (const run of text.matchAll(RUN)) {
    const members = Array.from(run[0].matchAll(SLOT), (slot) => Number(slot[1]))
    if (members.length < 2) continue
    count += 1
    for (const member of members) gallery.set(member, "g" + count)
  }
  // In a table, the figures of one row (a before and an after, say) form a gallery.
  for (const row of text.matchAll(/<tr>[\s\S]*?<\/tr>/g)) {
    const members = Array.from(row[0].matchAll(SLOT), (slot) => Number(slot[1])).filter((member) => !gallery.has(member))
    if (members.length < 2) continue
    count += 1
    for (const member of members) gallery.set(member, "g" + count)
  }
  return text.replace(SLOT, (_match, index: string) => {
    const figure = figures[Number(index)] ?? ""
    const name = gallery.get(Number(index))
    return name ? figure.replace(/ class="([^"]*)"/, ` class="$1" data-gallery="${name}"`) : figure
  })
}
