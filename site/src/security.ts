import { HEAD_SCRIPT } from "./head-script.ts"

let headScriptHash: Promise<string> | undefined

async function sha256(text: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))
  return "sha256-" + btoa(String.fromCharCode(...digest))
}

function headers(scripts: string, connect = "'none'"): Headers {
  return new Headers({
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex, nofollow",
    "Content-Security-Policy": `default-src 'none'; style-src 'self' 'unsafe-inline'; img-src data:; font-src data:; script-src ${scripts}; connect-src ${connect}; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
  })
}

// Pages run the head script and the bundled chrome from /_astro; inline scripts in the Markdown do not.
export async function pageHeaders(): Promise<Headers> {
  headScriptHash ??= sha256(HEAD_SCRIPT)
  return headers(`'self' '${await headScriptHash}'`)
}

// Pages stored as finished HTML before rendering moved here, with their own inline script hashes.
export function legacyHeaders(scriptHashes: readonly string[]): Headers {
  const valid = scriptHashes.filter((hash) => /^sha256-[A-Za-z0-9+/]{43}=$/.test(hash))
  return headers(valid.length === 0 ? "'none'" : valid.map((hash) => "'" + hash + "'").join(" "))
}

// The home page also lists and deletes pages through the Worker's own API.
export async function homeHeaders(): Promise<Headers> {
  headScriptHash ??= sha256(HEAD_SCRIPT)
  return headers(`'self' '${await headScriptHash}'`, "'self'")
}
