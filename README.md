# opencode-artifacts

OpenCode plugin to publish, edit and delete HTML or Markdown artifacts served from a local preview server and at.stjhn.xyz; Mermaid fences render as inline SVG via Ondine.

## Layout

| Path | Responsibility |
| --- | --- |
| `index.ts` | Plugin entry; registers the tools |
| `tools/` | `artifact_publish`, `artifact_edit`, `artifact_delete` |
| `runtime.ts` | Starts the host when needed and reports local/public URLs |
| `host.ts` | Host process entry: server, startup sweep, tunnel |
| `server.ts` | Routing, security headers, HTTP handler |
| `store.ts` | Artifact records on disk: ids, validation, expiry |
| `tunnel.ts` | `cloudflared` process with restart backoff |
| `protocol.ts` | Ids, size limit, security headers and the upload body shared with the Worker |
| `remote.ts` | Uploads to and deletes from the Worker |
| `worker/` | Cloudflare Worker serving artifacts from Workers KV |
| `render/` | Markdown/HTML rendering, themes and extensions (see `render/README.md`) |

Themes: `gruvbox` (default, follows light/dark), `gruvbox-dark`, `gruvbox-light`.

## Public hosting

Artifacts are always rendered and kept on this Mac, and previewed at `localUrl`. The public copy at
`https://at.stjhn.xyz/<id>` comes from one of two places:

| Mode | Turned on by | Notes |
| --- | --- | --- |
| Worker (preferred) | `~/.config/opencode/artifacts/worker-token` | Rendered HTML is uploaded to Workers KV and served when the Mac is off. Edits can take up to ~60s to reach every region. |
| Tunnel | `~/.config/opencode/artifacts/tunnel-token` | `cloudflared` exposes the local host; only reachable while the Mac is on. |

When both exist, the Worker is used. `OPENCODE_ARTIFACT_WORKER_URL` overrides the Worker's base URL.

### Deploying the Worker

```sh
cd worker && bun install
openssl rand -hex 32 > ~/.config/opencode/artifacts/worker-token && chmod 600 ~/.config/opencode/artifacts/worker-token
bunx cf deploy --secrets-file <(printf 'WRITE_TOKEN=%s\n' "$(cat ~/.config/opencode/artifacts/worker-token)")
```

`cf deploy` creates the KV namespace and attaches the `at.stjhn.xyz` custom domain, so the domain
must not already have a DNS record (such as the tunnel's CNAME).

Local development: `printf 'WRITE_TOKEN=dev\n' > worker/.env && cd worker && bunx cf dev`.
