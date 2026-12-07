---
name: artifacts
description: Publish Markdown as a shareable web page with artifact_publish, artifact_edit and artifact_delete. Use when the user wants a report, plan, diagram, chart or summary shared as a link.
---

# Artifacts

An artifact is one Markdown document published as a styled, self-contained web page at a short URL.
Send Markdown only: a `markdown` string or a `file` path to a `.md` file. HTML pages, CSS and scripts
cannot be published. The page adds its own chrome: a top bar with a palette picker, a contents rail
built from the headings, and a copy button on code blocks.

## Tools

| Tool | Use |
| --- | --- |
| `artifact_publish` | `title` (required), `markdown` or `file`, optional `theme`, `ttlMinutes` (default 240) |
| `artifact_edit` | Same `id` and URL. Pass new `markdown`/`file`, or a `patch` `{ search, replace }` (first exact match), or `title`, `theme`, `ttlMinutes` |
| `artifact_delete` | Remove an artifact now |

Prefer `patch` for small fixes; send the whole document only when most of it changes. Give the
user the returned `url` (or `localUrl` when there is no `url`, along with the `warning`).

## Writing a good artifact

- Start with one `#` heading, then `##` and `###` sections. Headings up to `###` fill the
  contents rail, so give a long document real sections.
- Use GitHub-flavoured Markdown: tables, task lists, footnotes and strikethrough all render. Wide
  tables scroll sideways on phones instead of widening the page.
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

A ````chart` fence holds a Vega-Lite JSON spec, drawn as SVG in the page's palette. Data must be
inline in `data.values`: any `url` is refused. Leave colours out; series take palette colours
automatically. A `title` becomes the chart's caption. Limit: 50,000 characters.

``````markdown
```chart
{
  "title": "Requests per day",
  "data": { "values": [{ "day": "Mon", "n": 120 }, { "day": "Tue", "n": 180 }] },
  "mark": "bar",
  "encoding": { "x": { "field": "day", "type": "nominal" }, "y": { "field": "n", "type": "quantitative" } }
}
```
``````

## Images

`![caption](/absolute/path/to/image.png)` embeds a local image (PNG, JPEG, GIF or WebP, up to
100 KB) with its alt text as the caption. Remote image URLs are not loaded.

## Themes

`theme` sets the starting palette; readers can switch and their choice is remembered. Families:
`gruvbox` (default), `catppuccin`, `rose-pine`, `solarized`, `tokyo-night`, `nord`. A family
alone follows the reader's light/dark setting; add `-dark` or `-light` to pin one where the
family has it (`tokyo-night` and `nord` are dark only).

## Errors

A diagram, chart or image that cannot render becomes a visible error block in the page instead of
failing the publish. The tool result lists each one in `problems`:

```json
"problems": [{ "line": 12, "block": "chart1", "message": "JSON Parse error: Expected '}'" }]
```

`line` is the block's first line in your Markdown and `block` is the error box's id (absent for a
remote image, which is left as a broken image). When `problems` is not empty, fix the source with
`artifact_edit` and a `patch`, and check that the edit's result comes back with `problems: []`.
