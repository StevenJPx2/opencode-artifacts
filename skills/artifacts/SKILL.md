---
name: artifacts
description: Publish Markdown as a shareable web page with artifact_publish, artifact_edit and artifact_delete. Use when the user wants a report, plan, diagram, chart or summary shared as a link.
---

# Artifacts

An artifact is one Markdown document published as a styled, self-contained web page at a short URL.
Send Markdown only: a `markdown` string or a `file` path to a `.md` file. HTML pages, CSS and scripts
cannot be published. The page adds its own chrome: a top bar with a palette picker and when the page
was published and last updated, a contents rail built from the headings, and a copy button on code
blocks.

## Tools

| Tool | Use |
| --- | --- |
| `artifact_publish` | `title` (required), `markdown` or `file`, optional `theme`, `view`, `ttlMinutes` (default 240) |
| `artifact_edit` | Same `id` and URL. Pass new `markdown`/`file`, or a `patch` `{ search, replace }` (first exact match), or `title`, `theme`, `view`, `ttlMinutes` |
| `artifact_delete` | Remove an artifact now |

Prefer `patch` for small fixes; send the whole document only when most of it changes. Give the
user the returned `url`.

## Writing a good artifact

- Start with one `#` heading, then `##` and `###` sections. Headings up to `###` fill the
  contents rail, so give a long document real sections.
- Use GitHub-flavoured Markdown: tables, task lists, footnotes and strikethrough all render. Wide
  tables scroll sideways on phones instead of widening the page.
- A table with 6 or more rows becomes interactive: a filter box, sortable headers and pages of 25
  rows. Each column's filter follows its data: numbers and dates get min/max or from/to ranges,
  columns with repeating values (a status, a team) get a multi-select of values with counts and can
  group the rows, other columns get a text filter. Identical rows merge into one marked ×N. So put
  data the reader may want to search, rank or count in one long table, keep a column to one kind
  of value, and write dates consistently (2026-12-07, 12-07 or Dec 7).
- Every page must read well on a phone: keep table columns few and prefer lists to wide tables.

## Code

Fenced blocks with a language are highlighted in the reader's palette: ````ts`, ````python`,
````bash`, ````json` and about 190 more. Unknown or missing languages show as plain text.

## Diagrams

A ````mermaid` fence becomes an SVG diagram (flowchart, sequence, class, state, ER and others),
up to 10,000 characters. Readers can open any diagram full screen.

``````markdown
```mermaid
flowchart LR
  A[Request] --> B{Cached?}
  B -->|yes| C[Serve]
  B -->|no| D[Build] --> C
```
``````

## Charts

Charts are Mermaid too, drawn in the page palette: pie, `xychart-beta` (bars and lines),
`sankey-beta`, `radar-beta` and `quadrantChart`. Data goes inline in the fence.

````markdown
```mermaid
xychart-beta
  title "Requests per day"
  x-axis [Mon, Tue, Wed]
  y-axis "Requests" 0 --> 200
  bar [120, 180, 150]
```
````

## Images

`![caption](/absolute/path/to/image.png)` embeds a local image (PNG, JPEG, GIF or WebP, up to
100 KB) with its alt text as the caption. Remote image URLs are not loaded: they become a notice
and a problem. Inline HTML such as `<kbd>`, `<sup>`, `<details>` and form controls (`<input>`, `<select>`,
`<textarea>`, for mock-ups; they submit nowhere) works, and selects and date, number, range and
color inputs show as the page's styled controls; `<script>`, `<iframe>`,
`<embed>` and `<object>` are removed and reported.

## Themes

`view` sets the view the page opens in: `reading` (default), `slides` (each `##` section's opening and each `###` part is a slide, whatever the screen size; a tall slide scrolls; pictures sit beside text on wide screens; `---` also starts a slide), `outline` (sections folded under their headings) or `print`. Readers can switch views from the top-right menu, and `?view=` in a link opens a view.

`theme` sets the starting palette; readers can switch and their choice is remembered. Families:
`gruvbox` (default), `catppuccin` and `tokyo-night`. A family
alone follows the reader's light/dark setting; add `-dark` or `-light` to pin one where the
family has it (`tokyo-night` is dark only).

## Errors

A diagram, image or embed that cannot render becomes a visible error block in the page instead of
failing the publish. The tool result lists each one in `problems`:

```json
"problems": [{ "line": 12, "block": "mermaid1", "message": "Parse error on line 3: ... got 'EOF'" }]
```

`line` is the block's first line in your Markdown and `block` is the error box's id, so
`url#block` jumps to it. When `problems` is not empty, fix the source with
`artifact_edit` and a `patch`, and check that the edit's result comes back with `problems: []`.
