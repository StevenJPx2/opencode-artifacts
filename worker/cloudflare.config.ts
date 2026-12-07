import { bindings, defineConfig } from "cf/config"
import * as entrypoint from "./index.ts" with { type: "cf-worker" }

export default defineConfig({
  worker: {
    name: "opencode-artifacts",
    entrypoint,
    compatibilityDate: "2026-12-01",
    domains: ["at.stjhn.xyz"],
    workersDev: false,
    env: {
      ARTIFACTS: bindings.kv(),
      WRITE_TOKEN: bindings.secret(),
    },
  },
})
