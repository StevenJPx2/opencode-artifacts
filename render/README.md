# render

Turns an artifact's Markdown into one self-contained HTML page, plus the CSP hashes of the page's own scripts.

| Module | Responsibility |
| --- | --- |
| `document.ts` | `composeContent` (pick Markdown and theme, carry over on edit), `renderPage`, `renderMarkdown` |
| `astro.ts` | `buildPage`: builds one page with Astro in a child process; inlines scripts and CSS; `scriptHash` |
| `extension.ts` | The `Extension` type and `remarkExtensions`, the remark plugin that hands fences and images to extensions |
| `extensions/index.ts` | `EXTENSIONS`: the extensions every page uses, in priority order |
| `extensions/mermaid.ts` | ` ```mermaid ` fences (diagrams and charts) → inline SVG via Ondine |
| `extensions/image.ts` | Local `![alt](path)` images → embedded data URIs with a caption |
| `extensions/code.ts` | Every other code block → `@pierre/highlights` colours for all palettes, language label, copy button |
| `lightbox.ts` | Full-screen view markup for diagrams; `site/src/chrome/lightbox.ts` opens and closes it |
| `theme.ts`, `palettes.ts` | Palette families, their modes and theme names (colours are in `site/src/styles/palettes.css`) |
| `escape.ts` | HTML escaping |
| `layout-harness.ts` | Loads pages in headless Chrome at phone to desktop widths and reports anything wider than the screen |

The page chrome (top bar with palette picker, contents rail, copy buttons) lives in `site/`:
`site/src/layouts/Artifact.astro`, its components, and `site/src/chrome/*.ts`, bundled into one inline script.

```mermaid
flowchart LR
  MD[Markdown] --> Doc[renderPage]
  Doc --> Build[buildPage]
  Build -->|child process, cwd = temp dir| Astro[Astro build]
  Astro -->|remarkExtensions| Ext[extensions]
  Astro --> Inline[inline scripts + CSS]
  Inline --> Post[lightboxes, table wrappers]
  Post --> Out[html + scriptHashes]
```

## Builds

Astro keeps build state under the process's working directory, so each build runs in its own `bun`
child process whose cwd is a fresh temp directory. Nothing is written to the user's project, parallel
builds cannot collide, and a build that runs past 60 seconds is killed. One build process stays warm between artifacts (about 0.2 s a build after the first).

## Scripts and CSP

Pages run only their own scripts: the layout's inline head script (applies the saved palette before
first paint) and the bundled chrome module. `buildPage` returns their exact texts and `renderPage` turns
them into `sha256-…` CSP sources. Markdown only reaches `<body>`, and body scripts are never hashed, so a
`<script>` in Markdown does not run. Post-processing must leave the hashed scripts byte-for-byte intact;
`renderPage` throws if it does not.

## Themes

Every page carries every palette family; `<html data-palette data-mode>` selects one, so readers
switch without a rebuild. A theme name is a family (`gruvbox`, follows light/dark) or a family plus
`-dark`/`-light`. Add a family by adding it to `FAMILIES` in `palettes.ts`, its colours to
`site/src/styles/palettes.css`, and its syntax themes to `SYNTAX` in `extensions/code.ts` and
`site/src/styles/code.css`.

## Styles

All CSS lives in `site/src/styles/*.css`, imported by the layout and components; Astro bundles and
minifies it and `buildPage` inlines it. Styles use the `--a-*` variables, never concrete colours.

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

```bash
bun run check   # vp check: format, lint and type check, warnings fail
bun run test    # vp test (Vitest) on the Bun runtime, which the plugin needs
bunx knip       # unused files, exports and dependencies
```
