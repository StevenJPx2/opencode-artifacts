import { spawn, type ChildProcess } from "node:child_process"
import { existsSync, statSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

const INITIAL_RESTART_DELAY_MS = 1_000
const MAX_RESTART_DELAY_MS = 30_000

let tunnelProcess: ChildProcess | undefined
let restartTimer: ReturnType<typeof setTimeout> | undefined
let restartDelay = INITIAL_RESTART_DELAY_MS

export function tunnelTokenFile(): string | undefined {
  const configHome = process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config")
  const path = process.env.OPENCODE_ARTIFACT_TUNNEL_TOKEN_FILE ?? join(configHome, "opencode", "artifacts", "tunnel-token")

  try {
    return existsSync(path) && statSync(path).isFile() ? path : undefined
  } catch {
    return undefined
  }
}

// Keeps one cloudflared process alive, restarting with capped exponential backoff while a token exists.
export function startTunnelOnce(): ChildProcess | undefined {
  if (tunnelProcess) return tunnelProcess

  const tokenFile = tunnelTokenFile()
  if (!tokenFile) return undefined

  const child = spawn("cloudflared", ["tunnel", "run", "--token-file", tokenFile], { detached: true, stdio: "ignore" })

  const restart = () => {
    if (tunnelProcess !== child) return
    tunnelProcess = undefined
    if (restartTimer || !tunnelTokenFile()) return

    const delay = restartDelay
    restartDelay = Math.min(restartDelay * 2, MAX_RESTART_DELAY_MS)
    restartTimer = setTimeout(() => {
      restartTimer = undefined
      startTunnelOnce()
    }, delay)
  }

  child.on("error", restart)
  child.on("exit", restart)
  child.unref()
  tunnelProcess = child
  return tunnelProcess
}
