import { startServer } from "./server.ts"
import { sweepRecords } from "./store.ts"

// Entry point spawned by runtime.ts: serve artifacts locally and drop expired ones.
export function run(): void {
  startServer()
  sweepRecords()
}

if (import.meta.main) run()
