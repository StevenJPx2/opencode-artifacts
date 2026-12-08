# render

Turns an artifact's Markdown into the HTML inside the page's `<main>`, its headings and its problems.
Runs in the Worker; `src/pages/[id].astro` wraps the result in `src/layouts/Artifact.astro`.

| Module | Responsibility |
| --- | --- |
| `render.ts` | `renderBody`: Markdown and uploaded images → body HTML, headings, problems |
| `extension.ts` | The `Extension` type and `remarkExtensions`, the remark plugin that hands fences and images to extensions |
| `extensions/index.ts` | `EXTENSIONS`: the extensions every page uses, in priority order |
| `extensions/mermaid.ts` | ` ```mermaid ` fences (diagrams and charts) → inline SVG via Ondine |
| `ondine.workerd.ts`, `ondine.node.ts` | Ondine for the Worker (precompiled WebAssembly) and for Node; `#ondine` picks one |
| `extensions/image.ts` | Local `![alt](path)` images, uploaded by the plugin → embedded data URIs with a caption |
| `extensions/code.ts` | Every other code block → `@pierre/highlights` colours for all palettes, language label, copy button |
| `lightbox.ts` | Full-screen view markup for diagrams; `src/chrome/lightbox.ts` opens and closes it |
| `theme.ts`, `palettes.ts` | Palette families, their modes and theme names (colours are in `src/styles/palettes.css`) |
| `escape.ts` | HTML escaping |
| `layout-harness.ts` | Loads pages in headless Chrome at phone to desktop widths and reports anything wider than the screen |

Around it in `src/`: `artifacts.ts` (auth, KV records, re-render on deploy, legacy pages),
`security.ts` and `head-script.ts` (CSP), and the page chrome in `layouts/`, `components/` and `chrome/`.

The page script (`src/chrome/`, one bundle):

| Module | Responsibility |
| --- | --- |
| `theme-picker.ts` | The palette and mode menu, with live preview |
| `scrollspy.ts` | The contents rail |
| `copy.ts`, `lightbox.ts` | Copy buttons on code; full-screen diagrams |
| `dates.ts`, `relative-time.ts` | Top bar dates ("updated 2 hours ago", exact time on hover), refreshed each minute |
| `tables.ts` | Tables of 6+ rows: merges identical rows (×N), wires the controls, renders rows and group headings; the page's own rows are reordered, never re-rendered |
| `column-types.ts`, `compare-cells.ts` | Each column's kind (number, date, category, text) from its cells; how cells parse, sort and compare |
| `grid-model.ts` | The TanStack Table instance: features, per-kind filters (range, picked values, text), grouping |
| `grid-controls.ts` | Filter box, group-by picker, filter row (value pickers with counts, date and number ranges), pager, sort headers |
| `controls/` | The page's styled controls on `@ui-sdk/web`: `choice.ts` (a dropdown up to 8 options, a combobox beyond), date, number, slider and color fields; `dom.ts` helpers |
| `forms.ts` | Turns `<select>` and date, number, range and color inputs written in the Markdown into those controls |

Dates come from the Worker: `published` on the first PUT (the plugin sends it back on edits) and
`updated` on every PUT. "updated" shows only when it is more than a minute after "published".

## Scripts and CSP

Pages run the layout's inline head script (applies the saved palette before first paint), allowed by
its hash, and the bundled chrome module from `/_astro` (`'self'`). A `<script>` in Markdown does not run.

## Themes

Every page carries every palette family; `<html data-palette data-mode>` selects one, so readers
switch without a rebuild. A theme name is a family (`gruvbox`, follows light/dark) or a family plus
`-dark`/`-light`. Add a family by adding it to `FAMILIES` in `palettes.ts`, its colours to
`site/src/styles/palettes.css`, and its syntax themes to `SYNTAX` in `extensions/code.ts` and
`site/src/styles/code.css`.

## Styles

All CSS lives in `site/src/styles/*.css`, imported by the layout and components; Astro bundles and
minifies it. Styles use the `--a-*` variables, never concrete colours.

## Extensions

`remarkExtensions` walks the Markdown tree in document order:

- **Fences**: a `code` node whose language an extension claims in `fences` gets that handler's HTML.
- **Code**: any other `code` node goes to the first extension with a `code` handler.
- **Images**: each `image` handler is tried in order; `undefined` passes the image on. An image alone in
  its paragraph replaces the paragraph, so figures are not wrapped in `<p>`.

```ts
import type { Extension } from "../extension.ts"

export const callout: Extension = {
  name: "callout",
  fences: {
    callout: (source, ctx) => '<aside id="' + ctx.nextId("callout") + '" class="callout">' + escapeHtml(source) + "</aside>",
  },
}
```

Its styles go in `site/src/styles/callout.css`, imported by `Artifact.astro`. Add it to `EXTENSIONS` and give it a fixture in `layout.test.ts`; that test fails for an extension without one.

## Checks

Run from the repository root: `bun run test` builds the site, starts it with `wrangler dev`, and
publishes test documents to it (`test/worker.ts`).

## Hover

One rule for the whole page, in `styles/base.css`:

- Anything pressable (buttons, fields, the pager, copy, menu and list options, calendar days, table headers, the group toggle, the theme button, icon buttons, chip ×) gets `--a-hover`, the text color at 10%, laid over its own fill as a background image, and brighter text (`--a-hover-fg`). Borders don't change. It reads lighter on dark palettes and darker on light ones.
- Text (links, the contents rail) changes color only.
- Disclosures are the one border change: hovering a summary brightens its box's border.
- An option reached with the arrow keys looks the same as one under the pointer; tabbing to a control shows the accent focus outline.
- Pointer hover styles sit inside `@media (hover: hover) and (pointer: fine)`, so a tap on a phone leaves nothing stuck. Hover changes are instant.
