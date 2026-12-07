# opencode-artifacts

OpenCode plugin that publishes Markdown as a styled, self-contained web page at a short link
(`https://at.stjhn.xyz/<id>`). Agents send Markdown only; the page adds a palette picker, a
contents rail, highlighted code with copy buttons, and Mermaid diagrams and charts drawn by Ondine.

The plugin registers four tools (`artifact_publish`, `artifact_edit`, `artifact_status`, `artifact_delete`) and an
`artifacts` skill with the authoring guide (`skills/artifacts/SKILL.md`).

## Install

In `~/.config/opencode/opencode.jsonc`:

```jsonc
"plugin": ["github:StevenJPx2/opencode-artifacts#main"]
```

Public links need the Worker's write token at `~/.config/opencode/artifacts/worker-token`. Without it,
artifacts are only available at the local preview URL.

## Tool result

```json
{
  "id": "23c5bf",
  "status": "ready",
  "url": "https://at.stjhn.xyz/23c5bf",
  "localUrl": "http://127.0.0.1:41783/__artifact/23c5bf",
  "expiresAt": 1797243142784,
  "problems": [{ "line": 12, "block": "mermaid1", "message": "Parse error on line 3: …" }]
}
```

`problems` lists every block that rendered as an error box (broken diagrams, missing or oversized
images, remote images, scripts and frames). `warning` appears when the public upload failed.

Publish and edit wait up to 3 s (`OPENCODE_ARTIFACT_DEADLINE_MS`). A slower render returns
`status: "generating"` with the URL and finishes in the background; `artifact_status` returns the final
result. Builds run in a warm Astro process, so a typical publish takes about 0.75 s.

## Layout

| Path | Responsibility |
| --- | --- |
| `index.ts` | Plugin entry; registers the tools and the skill |
| `tools/` | `artifact_publish`, `artifact_edit`, `artifact_status`, `artifact_delete` |
| `jobs.ts` | The publish deadline: past it, a Generating… page and a background finish |
| `skills/` | The `artifacts` skill |
| `runtime.ts` | Starts the local host when needed, uploads to the Worker, builds the tool result |
| `host.ts` | Host process entry: local preview server and startup sweep |
| `server.ts` | Local preview routing and HTTP handler |
| `store.ts` | Artifact records on disk: ids, validation, expiry |
| `protocol.ts` | Ids, size limit, security headers and the upload body shared with the Worker |
| `remote.ts` | Uploads to and deletes from the Worker |
| `worker/` | Cloudflare Worker serving artifacts from Workers KV |
| `render/` | Markdown to page: Astro build, extensions, themes (see `render/README.md`) |
| `site/` | The page layout and its chrome: top bar, contents rail, scripts |

## Public hosting

Artifacts are rendered and kept on this Mac and previewed at `localUrl`. The public copy is uploaded
to Workers KV and served by the Worker, so it stays up when the Mac is off. Edits can take up to
about 60 s to reach every region. `OPENCODE_ARTIFACT_WORKER_URL` overrides the Worker's base URL.

Pages run only their own scripts, allowed by SHA-256 hash in the Content-Security-Policy, and make no
network requests. Pages are capped at 2 MB.

### Deploying the Worker

```sh
cd worker && bun install
openssl rand -hex 32 > ~/.config/opencode/artifacts/worker-token && chmod 600 ~/.config/opencode/artifacts/worker-token
CLOUDFLARE_ACCOUNT_ID=<account> bunx cf deploy --secrets-file <(printf 'WRITE_TOKEN=%s\n' "$(cat ~/.config/opencode/artifacts/worker-token)")
```

`cf deploy` creates the KV namespace and attaches the `at.stjhn.xyz` custom domain, so the domain
must not already have a DNS record.

Local development: `printf 'WRITE_TOKEN=dev\n' > worker/.env && cd worker && bunx cf dev`.

## Checks

```sh
bun run check   # vp check: format, lint, type check; warnings fail
bun run test    # vp test on the Bun runtime
bunx knip       # unused files, exports and dependencies
(cd worker && bun test)
```
