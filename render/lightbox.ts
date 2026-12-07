// Figures marked data-zoom open full screen (styles: site/src/styles/lightbox.css). The page script (site/src/chrome/lightbox.ts) drives
// an "open" class, with Escape and the close button; :target is the fallback when scripts are off
// (some browsers do not update :target reliably when the fragment changes, so it is not relied on).
// The links still work without scripts: the figure's id opens it, an anchor just above closes it.
// Astro reserializes the page, so the bare attribute may come back as data-zoom="".
const ZOOMABLE = /<figure id="([^"]+)" class="([^"]*)"([^>]*) data-zoom(?:="")?>/g

export function addLightboxes(html: string): string {
  return html.replace(
    ZOOMABLE,
    (_match, id: string, classes: string, attributes: string) =>
      '<a id="' +
      id +
      '-at" class="artifact-zoom-anchor"></a>' +
      '<figure id="' +
      id +
      '" class="' +
      classes +
      ' artifact-zoom"' +
      attributes +
      ">" +
      '<a class="artifact-zoom-open" href="#' +
      id +
      '" aria-label="Expand"></a>' +
      '<a class="artifact-zoom-close" href="#' +
      id +
      '-at" aria-label="Close">[x] close</a>',
  )
}
