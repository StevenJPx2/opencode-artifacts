// Figures marked data-zoom open full screen without scripts: the figure's own id is the URL
// fragment, and :target styles it as an overlay. Closing jumps back to an anchor just above it,
// so the reader keeps their place; the browser's back button also closes it.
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

export const LIGHTBOX_STYLES = String.raw`
.artifact-zoom { position: relative; }
.artifact-zoom-anchor { display: block; height: 0; }
.artifact-zoom-open { position: absolute; inset: 0; z-index: 1; cursor: zoom-in; }
.artifact-zoom-close { display: none; }
.artifact-zoom:target {
  position: fixed; inset: 0; z-index: 100; margin: 0; padding: 3rem 1rem 1rem;
  background: var(--a-bg); border: 0; overflow: auto; text-align: center;
}
.artifact-zoom:target > .artifact-zoom-open { display: none; }
.artifact-zoom:target > .artifact-zoom-close {
  display: block; position: fixed; top: 0.5rem; right: 0.75rem; z-index: 2;
  padding: 0.25rem 0.75rem; border: 1px solid var(--a-border-strong); background: var(--a-surface);
  color: var(--a-fg-strong); text-decoration: none;
}
.artifact-zoom:target > figcaption { position: fixed; top: 0.75rem; left: 1rem; background: none; }
/* !important beats the inline max-width Ondine puts on its SVGs. */
.artifact-zoom:target > svg { width: 100%; max-width: none !important; height: auto; max-height: calc(100vh - 4rem); margin: 0 auto; }
/* On phones, show the diagram at its own size and pan instead of shrinking it further. */
@media (max-width: 40rem) {
  .artifact-zoom:target > svg { width: auto; min-width: 100%; max-height: none; }
}
`
