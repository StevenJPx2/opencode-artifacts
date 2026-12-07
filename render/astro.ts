import { unified } from "@astrojs/markdown-remark"
import { build } from "astro"
import { spawn } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { remarkExtensions, type Problem } from "./extension.ts"
import { EXTENSIONS } from "./extensions/index.ts"

const SITE_ROOT = fileURLToPath(new URL("../site", import.meta.url))
const LAYOUT = join(SITE_ROOT, "src", "layouts", "Artifact.astro")
const SELF = fileURLToPath(import.meta.url)
const BUILD_TIMEOUT_MS = 60_000

export type PageInput = { markdown: string; title: string; css: string; theme: string }
// scripts are the exact texts of the page's own inline scripts, for CSP hashes.
export type BuiltPage = { html: string; scripts: string[]; problems: Problem[] }

// JSON strings are valid YAML scalars, so frontmatter values need no YAML escaping.
function page(input: PageInput): string {
  const frontmatter = [
    "layout: " + JSON.stringify(LAYOUT),
    "title: " + JSON.stringify(input.title),
    "theme: " + JSON.stringify(input.theme),
    "css: " + JSON.stringify(input.css),
  ].join("\n")
  return "---\n" + frontmatter + "\n---\n" + input.markdown
}

const MODULE_SCRIPT = /<script type="module" src="(\/_astro\/[^"]+\.js)"><\/script>/g

// Astro writes bundled component scripts as files; each artifact must be one file, so they are
// read back in place. A script that still imports a chunk would break offline, so that fails.
function inlineScripts(dist: string, html: string, scripts: string[]): string {
  return html.replace(MODULE_SCRIPT, (_match, src: string) => {
    const code = readFileSync(join(dist, src), "utf8")
    if (/^\s*import\s|\bimport\(/m.test(code)) throw new Error("bundled script " + src + " imports another chunk")
    const text = code.replaceAll("</script", "<\\/script")
    scripts.push(text)
    return '<script type="module">' + text + "</script>"
  })
}

// The layout's is:inline scripts are the only scripts in <head>; Markdown only reaches <body>.
function headScripts(html: string): string[] {
  const head = html.slice(0, html.indexOf("</head>"))
  return Array.from(head.matchAll(/<script>([\s\S]*?)<\/script>/g), (match) => match[1] ?? "")
}

export function scriptHash(text: string): string {
  return "sha256-" + createHash("sha256").update(text, "utf8").digest("base64")
}

// With code splitting off, Astro still writes component CSS to a file but no longer links it,
// so every emitted stylesheet is inlined into the head and any leftover link is dropped.
function inlineStyles(dist: string, html: string): string {
  const assets = join(dist, "_astro")
  const files = existsSync(assets)
    ? readdirSync(assets)
        .filter((name) => name.endsWith(".css"))
        .sort()
    : []
  const css = files.map((name) => readFileSync(join(assets, name), "utf8")).join("\n")
  const unlinked = html.replace(/<link rel="stylesheet" href="\/_astro\/[^"]+\.css"\s*\/?>/g, "")
  return css === "" ? unlinked : unlinked.replace("</head>", "<style>" + css.replaceAll("</style", "<\\/style") + "</style></head>")
}

// Runs inside the child process, whose cwd is the work directory: Astro puts its build state
// (.astro/) under the cwd, so this keeps it out of the user's project and apart from other builds.
async function buildInWorkDir(work: string, input: PageInput): Promise<BuiltPage> {
  const problems: Problem[] = []
  const srcDir = join(work, "src")
  mkdirSync(join(srcDir, "pages"), { recursive: true })
  const source = page(input)
  writeFileSync(join(srcDir, "pages", "index.md"), source)
  await build({
    root: SITE_ROOT,
    srcDir,
    outDir: join(work, "dist"),
    cacheDir: join(work, "cache"),
    logLevel: "silent",
    build: { inlineStylesheets: "always" },
    // One page, one script: keep lazily loaded modules in the same bundle so it can be inlined.
    vite: { build: { rolldownOptions: { output: { codeSplitting: false } } } },
    markdown: { syntaxHighlight: false, processor: unified({ remarkPlugins: [remarkExtensions(EXTENSIONS, problems)] }) },
  })
  const dist = join(work, "dist")
  const styled = inlineStyles(dist, readFileSync(join(dist, "index.html"), "utf8"))
  const scripts = headScripts(styled)
  // Lines count from the agent's Markdown, not the generated page with its frontmatter in front.
  const offset = source.split("\n").length - input.markdown.split("\n").length
  const located = problems.map((problem) => ({ ...problem, line: problem.line === undefined ? undefined : problem.line - offset }))
  return { html: inlineScripts(dist, styled, scripts), scripts, problems: located }
}

function runChild(work: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn("bun", [SELF], { cwd: work, stdio: ["ignore", "ignore", "pipe"] })
    let stderr = ""
    child.stderr.on("data", (chunk: Buffer) => {
      if (stderr.length < 4000) stderr += chunk.toString()
    })
    const timer = setTimeout(() => child.kill("SIGKILL"), BUILD_TIMEOUT_MS)
    child.on("error", reject)
    child.on("exit", (code, signal) => {
      clearTimeout(timer)
      if (code === 0) return resolve()
      if (signal === "SIGKILL") return reject(new Error("artifact build took longer than " + BUILD_TIMEOUT_MS / 1000 + "s"))
      reject(
        new Error(
          "artifact build failed: " +
            (stderr
              .trim()
              .split("\n")
              .find((line) => /error/i.test(line)) ?? stderr.trim()),
        ),
      )
    })
  })
}

export async function buildPage(input: PageInput): Promise<BuiltPage> {
  const work = mkdtempSync(join(tmpdir(), "artifact-build-"))
  try {
    writeFileSync(join(work, "input.json"), JSON.stringify(input))
    await runChild(work)
    return JSON.parse(readFileSync(join(work, "output.json"), "utf8")) as BuiltPage
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

if (import.meta.main) {
  const work = process.cwd()
  const input = JSON.parse(readFileSync(join(work, "input.json"), "utf8")) as PageInput
  writeFileSync(join(work, "output.json"), JSON.stringify(await buildInWorkDir(work, input)))
}
