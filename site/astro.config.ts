import cloudflare from "@astrojs/cloudflare"
import { defineConfig } from "astro/config"

export default defineConfig({
  output: "server",
  adapter: cloudflare({ imageService: "passthrough" }),
  // Artifacts never use Astro sessions; without this the adapter provisions a SESSION KV namespace.
  session: { driver: "memory" },
  vite: {
    // Pages rendered by an older deploy are rendered again on view (see src/artifacts.ts).
    define: { __RENDER_VERSION__: JSON.stringify(String(Date.now())) },
    // The chrome script is served from /_astro, never inlined, so the CSP only allows 'self'.
    build: { assetsInlineLimit: 0 },
  },
})
