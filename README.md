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
| `render/` | Markdown/HTML rendering, themes and extensions (see `render/README.md`) |

Themes: `gruvbox` (default, follows light/dark), `gruvbox-dark`, `gruvbox-light`.
