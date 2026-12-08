# opencode-artifacts

OpenCode plugin that publishes Markdown as a styled web page at a short link
(`https://at.stjhn.xyz/<id>`). Agents send Markdown only; the page adds a palette picker, a
contents rail, highlighted code with copy buttons, and Mermaid diagrams and charts drawn by Ondine.

The plugin registers three tools (`artifact_publish`, `artifact_edit`, `artifact_delete`) and an
`artifacts` skill with the authoring guide (`skills/artifacts/SKILL.md`).

## Install

In `~/.config/opencode/opencode.jsonc`:

```jsonc
"plugin": ["github:StevenJPx2/opencode-artifacts#main"]
```

Publishing needs the Worker's write token at `~/.config/opencode/artifacts/worker-token`.

## Tool result

```json
{
  "id": "23c5bf",
  "url": "https://at.stjhn.xyz/23c5bf",
  "expiresAt": 1797243142784,
  "problems": [{ "line": 12, "block": "mermaid1", "message": "Parse error on line 3: …" }]
}
```

`problems` lists every block that rendered as an error box (broken diagrams, missing or oversized
images, remote images, scripts and frames).

## How it works

The plugin is a thin client. It sends the Markdown, title, theme, expiry and any local images the
Markdown names (read from disk, base64) to the Worker. The Worker (`site/`, Astro on Cloudflare)
renders the Markdown, stores the source and the rendered body in Workers KV, and answers with the
`problems`. Viewing a page wraps the stored body in the layout. A page rendered by an older deploy is
rendered again when viewed, so rendering fixes reach every live artifact.

The Worker replies once the page is rendered and saves it to KV after the reply (KV writes take
about 0.4 s), so a publish or edit takes about 0.1 s. A new link can 404 for a moment, and an edit
can take a few seconds to show, since KV caches reads at the edge. Edits start from the Markdown the
plugin last sent for that id, falling back to the stored source (`GET /<id>?source`), so quick edits
in a row never drop one. New ids are 8 hex characters; publishing does not check for a collision.

Pages run only the head script (allowed by hash) and the bundled chrome from `/_astro`, and make no
network requests.

The home page (`/`) lists every active page, newest first, with a delete button, once the write
token (`~/.config/opencode/artifacts/worker-token`) is entered; it stays in that browser's storage.
The list comes from `GET /api/artifacts` with the token. Without it the page shows only the sign-in.

## Markdown source

Every page's Markdown is at `/<id>.md` (`text/markdown`), so agents can read a page without parsing its HTML. The page points there with `<link rel="alternate" type="text/markdown">` and an HTML comment at the top of its body.

## Link previews

Every page has a description (its first paragraph), Open Graph and X card tags, and a preview image at `/<id>/og.png`: a 1200×630 card in the page's palette, drawn by the Worker with `cf-workers-og`. Pages ask search engines not to index them (`noindex` in the page and the `X-Robots-Tag` header).

## Layout

| Path | Responsibility |
| --- | --- |
| `index.ts` | Plugin entry; registers the tools and the skill |
| `tools/` | `artifact_publish`, `artifact_edit`, `artifact_delete` |
| `images.ts` | Reads the local images the Markdown names, for the upload |
| `remote.ts` | Talks to the Worker: publish, fetch source, delete |
| `protocol.ts` | Ids, limits and the request and reply shapes shared with the Worker |
| `skills/` | The `artifacts` skill |
| `site/` | The Worker: Astro app, routes, storage, rendering (see `site/src/render/README.md`) |

## Deploying the Worker

```sh
cd site && bun install   # the site has its own dependencies; the plugin needs none of them
openssl rand -hex 32 > ~/.config/opencode/artifacts/worker-token && chmod 600 ~/.config/opencode/artifacts/worker-token
npx wrangler secret put WRITE_TOKEN < ~/.config/opencode/artifacts/worker-token
npm run deploy   # astro build && wrangler deploy
```

Run Wrangler with Node; it cannot run under Bun. Local development: `printf 'WRITE_TOKEN=dev\n' > site/.dev.vars && cd site && npx astro dev`.
`OPENCODE_ARTIFACT_WORKER_URL` points the plugin at another Worker.

## Checks

```sh
bun run check   # vp check: format, lint, type check; warnings fail
bun run test    # vp test on Node; builds the site and runs it with wrangler dev
bunx knip       # unused files, exports and dependencies
```
