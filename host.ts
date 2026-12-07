import { startServer } from "./server.ts"
import { sweepRecords } from "./store.ts"
import { startTunnelOnce } from "./tunnel.ts"

// Entry point spawned by runtime.ts: serve artifacts, drop expired ones, and expose them publicly.
export function run(): void {
  startServer()
  sweepRecords()
  startTunnelOnce()
}

if (import.meta.main) run()
