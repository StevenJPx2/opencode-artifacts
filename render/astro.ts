import { unified } from "@astrojs/markdown-remark"
import { build } from "astro"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { remarkExtensions, type Extension } from "./extension.ts"

const SITE_ROOT = fileURLToPath(new URL("../site", import.meta.url))
const LAYOUT = join(SITE_ROOT, "src", "layouts", "Artifact.astro")
const BUILD_TIMEOUT_MS = 60_000

export type PageInput = { markdown: string; title: string; css: string; theme: string }
// scripts are the exact texts of the page's own inline scripts, for CSP hashes.
export type BuiltPage = { html: string; scripts: string[] }

// Astro builds one project at a time; publishes queue behind each other.
let queue: Promise<unknown> = Promise.resolve()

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
  const files = existsSync(assets) ? readdirSync(assets).filter((name) => name.endsWith(".css")).sort() : []
  const css = files.map((name) => readFileSync(join(assets, name), "utf8")).join("\n")
  const unlinked = html.replace(/<link rel="stylesheet" href="\/_astro\/[^"]+\.css"\s*\/?>/g, "")
  return css === "" ? unlinked : unlinked.replace("</head>", "<style>" + css.replaceAll("</style", "<\\/style") + "</style></head>")
}

async function buildOnce(input: PageInput, extensions: readonly Extension[]): Promise<BuiltPage> {
  const work = mkdtempSync(join(tmpdir(), "artifact-build-"))
  try {
    const srcDir = join(work, "src")
    mkdirSync(join(srcDir, "pages"), { recursive: true })
    writeFileSync(join(srcDir, "pages", "index.md"), page(input))
    await build({
      root: SITE_ROOT,
      srcDir,
      outDir: join(work, "dist"),
      cacheDir: join(work, "cache"),
      logLevel: "silent",
      build: { inlineStylesheets: "always" },
      // One page, one script: keep lazily loaded modules in the same bundle so it can be inlined.
      vite: { build: { rolldownOptions: { output: { codeSplitting: false } } } },
      markdown: { syntaxHighlight: false, processor: unified({ remarkPlugins: [remarkExtensions(extensions)] }) },
    })
    const dist = join(work, "dist")
    const styled = inlineStyles(dist, readFileSync(join(dist, "index.html"), "utf8"))
    const scripts = headScripts(styled)
    return { html: inlineScripts(dist, styled, scripts), scripts }
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("artifact build took longer than " + BUILD_TIMEOUT_MS / 1000 + "s")), BUILD_TIMEOUT_MS)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

export function buildPage(input: PageInput, extensions: readonly Extension[]): Promise<BuiltPage> {
  const result = queue.then(() => buildOnce(input, extensions))
  queue = result.catch(() => undefined)
  return withTimeout(result)
}
