# render

Turns an artifact's source (Markdown or an HTML body) into one self-contained HTML document.

| Module | Responsibility |
| --- | --- |
| `document.ts` | `composeContent`, `renderMarkdown`, `renderBody`: pick the source, run extensions, wrap in the page shell |
| `theme.ts` | Palettes, themes and the base stylesheet, all through `--a-*` CSS variables |
| `extension.ts` | The `Extension` type and `applyExtensions`, which hands fences and images to extensions |
| `extensions/mermaid.ts` | ` ```mermaid ` fences → inline SVG via Ondine |
| `extensions/chart.ts` | ` ```chart ` fences (Vega-Lite JSON) → TUI-styled SVG in a titled box |
| `extensions/image.ts` | Local `![alt](path)` images → embedded data URIs with a caption |
| `escape.ts` | HTML escaping shared by the above |

```mermaid
flowchart LR
  MD[Markdown] --> Bun[Bun.markdown.html]
  Bun --> Ext[applyExtensions]
  Ext -->|html + used extension CSS| Doc[renderBody]
  Body[HTML body] --> Doc
  Theme[theme.ts stylesheet] --> Doc
  Doc --> HTML[document]
```

## Themes

A theme has a dark palette, a light palette, or both. With both, the page follows the reader's
`prefers-color-scheme`. Every palette role becomes a variable (`fgStrong` → `--a-fg-strong`), and
all CSS, including extension CSS, uses only those variables.

Add a theme by adding an entry to `THEMES`; it becomes a valid `theme` value for the tools:

```ts
const NORD_DARK: Palette = { bg: "#2e3440", /* …every role… */ }
export const THEMES = {
  // …
  nord: { dark: NORD_DARK },
}
```

Passing `styles` replaces the whole generated stylesheet, theme included.

## Extensions

Bun renders the Markdown first. `applyExtensions` then gives each extension two exact places in
Bun's output:

- **Fences**: `<pre><code class="language-X">`. The handler for language `X` gets the unescaped source.
- **Images**: `<img src alt>`. Each `image` handler is tried in order; `undefined` passes the image on.

A figure that is alone in its paragraph is lifted out of the `<p>`. Only extensions that rendered
something add their `styles`. Markup that only looks similar, such as raw HTML or a fence shown
inside another fence, is left alone.

```ts
import type { Extension } from "../extension.ts"

export const callout: Extension = {
  name: "callout",
  fences: {
    note: (source, ctx) => `<aside id="${ctx.nextId("note")}" class="callout">${escapeHtml(source)}</aside>`,
  },
  styles: ".callout { border-left: 3px solid var(--a-accent); padding-left: 1rem; }",
}
```

Register it in `EXTENSIONS` in `document.ts`. Handlers return finished HTML and must escape anything
taken from the source. Markdown artifacts are served without scripts, so an extension renders
everything at publish time.

## Charts

A ````chart` fence holds a [Vega-Lite](https://vega.github.io/vega-lite/) spec as JSON. It is drawn to SVG
at publish time with a terminal look (monospace, square marks, dashed grid, legend underneath) and the
palette's `series1`…`series6` colours, so it follows light/dark like everything else. The spec's
`title` becomes the box caption. Data must be inline (`data.values`); specs that mention a URL are refused.
For quick pie or bar charts, Mermaid's `pie` and `xychart-beta` also work.
