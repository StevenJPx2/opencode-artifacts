import { execFile } from "node:child_process"
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

// Phone, large phone, tablet and desktop widths every artifact must fit.
export const VIEWPORT_WIDTHS = [320, 375, 414, 768, 1280] as const

export type LayoutCase = { name: string; html: string }

export type Overflow = {
  case: string
  width: number
  scrollWidth: number
  // Outermost elements sticking out past the viewport outside any scroll container.
  offenders: string[]
}

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
]

export function findChrome(): string | undefined {
  return CHROME_CANDIDATES.find((path): path is string => path !== undefined && existsSync(path))
}

function attribute(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;")
}

// Runs inside the page: srcdoc frames share the parent's origin, so their documents are readable.
const MEASURE = String.raw`
function measure(frame) {
  const doc = frame.contentDocument
  const root = doc.documentElement
  const limit = root.clientWidth + 0.5
  const clipped = (el) => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const o = getComputedStyle(p).overflowX
      if (o === "auto" || o === "scroll" || o === "hidden" || o === "clip") return true
    }
    return false
  }
  const offenders = []
  for (const el of doc.body.querySelectorAll("*")) {
    if (el.getBoundingClientRect().right <= limit || clipped(el)) continue
    const parent = el.parentElement
    if (parent && parent !== doc.body && parent.getBoundingClientRect().right > limit && !clipped(parent)) continue
    offenders.push(el.tagName.toLowerCase() + (el.className && el.className.baseVal === undefined && el.className ? "." + String(el.className).split(" ").join(".") : ""))
  }
  return { case: frame.dataset.case, width: Number(frame.dataset.width), scrollWidth: root.scrollWidth, clientWidth: root.clientWidth, offenders }
}
addEventListener("load", () => {
  const results = [...document.querySelectorAll("iframe")].map(measure)
  document.getElementById("result").textContent = JSON.stringify(results)
})
`

type Measurement = Overflow & { clientWidth: number }

// Loads a harness page in headless Chrome and returns the text its script leaves in #result.
// Harness pages hold the pages under test in srcdoc frames, which share the harness's origin.
// crossOrigin lets those frames load the page's module script from the Worker without CORS headers.
export async function runInChrome(chrome: string, harness: string, options: { crossOrigin?: boolean } = {}): Promise<string> {
  const directory = mkdtempSync(join(tmpdir(), "artifact-chrome-"))
  try {
    const page = join(directory, "harness.html")
    writeFileSync(page, harness)
    const args = [
      "--headless=new",
      "--disable-gpu",
      "--hide-scrollbars",
      ...(options.crossOrigin ? ["--disable-web-security"] : []),
      "--user-data-dir=" + join(directory, "profile"),
      "--virtual-time-budget=10000",
      "--dump-dom",
      "file://" + page,
    ]
    const dom = await new Promise<string>((resolve, reject) =>
      execFile(chrome, args, { timeout: 110_000, maxBuffer: 64_000_000 }, (error, stdout) => (error ? reject(error) : resolve(stdout))),
    )
    const result = dom.match(/<pre id="result">([^<]*)<\/pre>/)?.[1]
    if (result === undefined) throw new Error("the harness page left no result")
    return result.replaceAll("&quot;", '"').replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&")
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}

// A harness page with one frame per page and a script that fills #result once all have loaded.
export function framesPage(frames: readonly ({ attributes: string } & ({ html: string } | { url: string }))[], script: string): string {
  const markup = frames.map(
    (frame) =>
      "<iframe " +
      frame.attributes +
      ("url" in frame ? ' src="' + attribute(frame.url) + '"' : ' srcdoc="' + attribute(frame.html) + '"') +
      "></iframe>",
  )
  return '<!doctype html><html><body><pre id="result"></pre>' + markup.join("") + "<script>" + script + "</script></body></html>"
}

// Loads every case at every width in one headless Chrome run and returns the ones wider than the screen.
export async function findOverflows(
  chrome: string,
  cases: readonly LayoutCase[],
  widths: readonly number[] = VIEWPORT_WIDTHS,
): Promise<Overflow[]> {
  const frames = cases.flatMap((layoutCase) =>
    widths.map((width) => ({
      attributes:
        'data-case="' +
        attribute(layoutCase.name) +
        '" data-width="' +
        width +
        '" style="width:' +
        width +
        'px;height:900px;border:0;display:block"',
      html: layoutCase.html,
    })),
  )
  const measured = JSON.parse(await runInChrome(chrome, framesPage(frames, MEASURE), { crossOrigin: true })) as Measurement[]
  if (measured.length !== cases.length * widths.length) throw new Error("layout harness measured " + measured.length + " frames")
  return measured.filter((m) => m.scrollWidth > m.clientWidth).map(({ clientWidth: _clientWidth, ...overflow }) => overflow)
}
