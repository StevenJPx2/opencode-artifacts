import { spawn, spawnSync } from "node:child_process"
import { createServer } from "node:net"
import type { TestProject } from "vite-plus/test/node"

const SITE = new URL("..", import.meta.url).pathname
export const TEST_TOKEN = "test-token"

declare module "vite-plus/test" {
  export interface ProvidedContext {
    workerUrl: string
  }
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer().listen(0, () => {
      const address = server.address()
      server.close(() => (typeof address === "object" && address ? resolve(address.port) : reject(new Error("no port"))))
    })
  })
}

async function waitFor(url: string, deadline: number): Promise<void> {
  while (Date.now() < deadline) {
    try {
      await fetch(url)
      return
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250))
    }
  }
  throw new Error("the Worker did not start: " + url)
}

// Builds the site once and runs it in the local Workers runtime, so tests publish to the real thing.
export default async function setup(project: TestProject) {
  const build = spawnSync("npx", ["astro", "build"], { cwd: SITE, encoding: "utf8" })
  if (build.status !== 0) throw new Error("astro build failed\n" + build.stdout + build.stderr)
  const port = await freePort()
  const preview = spawn(
    "npx",
    ["wrangler", "dev", "--port", String(port), "--var", "WRITE_TOKEN:" + TEST_TOKEN, "--persist-to", ".wrangler/test"],
    {
      cwd: SITE,
      stdio: "ignore",
      detached: true,
    },
  )
  const url = "http://localhost:" + port
  await waitFor(url, Date.now() + 60_000)
  project.provide("workerUrl", url)
  return () => {
    if (preview.pid) process.kill(-preview.pid)
  }
}
