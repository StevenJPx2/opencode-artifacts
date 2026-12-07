import { appendAll, button, el } from "../chrome/controls/dom.ts"
import { relativeTime } from "../chrome/relative-time.ts"

// The owner's home page: every page that has not expired, with a link and a delete button. The
// write token stays in this browser's storage; artifact pages can't read it, since their CSP runs
// none of their own scripts.

type Listed = { id: string; title: string; published?: number; updated?: number; expiresAt?: number }

const TOKEN_KEY = "artifacts-write-token"
const CONFIRM_MS = 4000
const EDIT_GRACE_MS = 60_000

const form = document.querySelector<HTMLFormElement>(".artifact-home-sign-in")
const list = document.querySelector<HTMLElement>(".artifact-home-list")
const pages = document.querySelector<HTMLElement>(".artifact-home-pages")
const count = document.querySelector<HTMLElement>(".artifact-home-count")
const error = document.querySelector<HTMLElement>(".artifact-home-error")

function call(path: string, method = "GET"): Promise<Response> {
  return fetch(path, { method, headers: { Authorization: "Bearer " + (localStorage.getItem(TOKEN_KEY) ?? "") } })
}

function signedOut(message = ""): void {
  localStorage.removeItem(TOKEN_KEY)
  if (list) list.hidden = true
  if (form) form.hidden = false
  if (error) error.textContent = message
}

function showCount(): void {
  const n = pages?.children.length ?? 0
  if (count) count.textContent = n === 1 ? "1 active page" : n + " active pages"
}

function when(label: string, time: number | undefined, now: number): HTMLElement | undefined {
  if (time === undefined) return undefined
  const span = el("span", "artifact-home-when", label + " " + relativeTime(time, now))
  span.title = new Date(time).toLocaleString()
  return span
}

// The first press asks again; a second within a few seconds deletes.
function deleteButton(page: Listed, item: HTMLElement): HTMLButtonElement {
  let armed: ReturnType<typeof setTimeout> | undefined
  const disarm = () => {
    armed = undefined
    remove.textContent = "delete"
    delete remove.dataset.armed
  }
  const remove = button("artifact-home-button artifact-home-delete", "delete", async () => {
    if (armed === undefined) {
      remove.textContent = "really delete?"
      remove.dataset.armed = ""
      armed = setTimeout(disarm, CONFIRM_MS)
      return
    }
    clearTimeout(armed)
    remove.disabled = true
    const response = await call("/" + page.id, "DELETE")
    if (response.status === 401) return signedOut("The token was not accepted.")
    if (!response.ok) {
      remove.disabled = false
      disarm()
      remove.textContent = "retry delete"
      return
    }
    item.remove()
    showCount()
  })
  remove.setAttribute("aria-label", "Delete " + (page.title || page.id))
  return remove
}

function row(page: Listed, now: number): HTMLElement {
  const item = el("li", "artifact-home-page")
  const link = el("a", "artifact-home-title", page.title || "(untitled)")
  link.href = "/" + page.id
  const edited = page.updated !== undefined && page.published !== undefined && page.updated - page.published > EDIT_GRACE_MS
  const meta = el("div", "artifact-home-meta")
  for (const part of [
    el("code", "artifact-home-id", page.id),
    edited ? when("updated", page.updated, now) : when("published", page.published, now),
    when("expires", page.expiresAt, now),
  ]) {
    if (part) meta.appendChild(part)
  }
  const text = el("div", "artifact-home-text")
  appendAll(text, link, meta)
  appendAll(item, text, deleteButton(page, item))
  return item
}

async function load(): Promise<void> {
  const response = await call("/api/artifacts")
  if (response.status === 401) return signedOut("The token was not accepted.")
  if (!response.ok) return signedOut("Could not load the pages (" + response.status + ").")
  const listed = (await response.json()) as Listed[]
  const now = Date.now()
  pages?.replaceChildren(...listed.map((page) => row(page, now)))
  showCount()
  if (form) form.hidden = true
  if (list) list.hidden = false
}

form?.addEventListener("submit", (event) => {
  event.preventDefault()
  const token = new FormData(form).get("token")
  if (typeof token !== "string" || !token) return
  localStorage.setItem(TOKEN_KEY, token)
  form.reset()
  void load()
})
document.querySelector(".artifact-home-sign-out")?.addEventListener("click", () => signedOut())

if (localStorage.getItem(TOKEN_KEY)) void load()
else signedOut()
