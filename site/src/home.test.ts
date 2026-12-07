import { expect, inject, test } from "vite-plus/test"
import { publish } from "../test/worker.ts"
import { TEST_TOKEN } from "../test/worker-setup.ts"

const auth = { Authorization: "Bearer " + TEST_TOKEN }

test("the home page lists active pages to the token holder, and a deleted page leaves the list", async () => {
  const base = inject("workerUrl")
  const home = await fetch(base + "/")
  expect(home.status).toBe(200)
  expect(home.headers.get("content-security-policy")).toContain("connect-src 'self'")
  expect(await home.text()).not.toContain("Listed page")

  expect((await fetch(base + "/api/artifacts")).status).toBe(401)
  const { url } = await publish("# Hi", { title: "Listed page", id: "abcdef12" })
  const listed = async () =>
    (await (await fetch(base + "/api/artifacts", { headers: auth })).json()) as { id: string; title: string; expiresAt: number }[]
  const entry = (await listed()).find((page) => page.id === "abcdef12")
  expect(entry?.title).toBe("Listed page")
  expect(entry?.expiresAt).toBeGreaterThan(Date.now())

  expect((await fetch(url, { method: "DELETE", headers: auth })).status).toBe(204)
  expect((await listed()).some((page) => page.id === "abcdef12")).toBe(false)
})
