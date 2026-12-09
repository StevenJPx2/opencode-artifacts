import { describe, expect, test } from "vite-plus/test"
import { inject } from "vite-plus/test"
import type { ArtifactSource } from "../../protocol.ts"
import { relativeTime, shortTime } from "./chrome/relative-time.ts"
import { publish } from "../test/worker.ts"
import { TEST_TOKEN } from "../test/worker-setup.ts"

const DAY = 86_400_000

function dates(html: string): Record<string, string> {
  const found: Record<string, string> = {}
  for (const match of html.matchAll(/data-kind="(\w+)">.*?<time datetime="([^"]+)"/g)) found[match[1] ?? ""] = match[2] ?? ""
  return found
}

async function source(id: string): Promise<ArtifactSource> {
  const response = await fetch(inject("workerUrl") + "/" + id + "?source", { headers: { Authorization: "Bearer " + TEST_TOKEN } })
  return (await response.json()) as ArtifactSource
}

describe("artifact dates", () => {
  test("a new artifact shows when it was published and nothing else", async () => {
    const before = Date.now()
    const shown = dates((await publish("# New", { id: "da7e0001" })).html)
    expect(Object.keys(shown)).toEqual(["published"])
    expect(Date.parse(shown.published ?? "")).toBeGreaterThanOrEqual(before - 1000)
  })

  test("an edit keeps the first publish date, adds the update, and serves it to the next edit", async () => {
    const published = Date.now() - 2 * DAY
    const shown = dates((await publish("# Edited", { id: "da7e0002", publishedAt: published })).html)
    expect(Date.parse(shown.published ?? "")).toBe(published)
    expect(Date.parse(shown.updated ?? "")).toBeGreaterThan(published + DAY)
    expect((await source("da7e0002")).publishedAt).toBe(published)
  })

  test("a publish date from the future is clamped to now", async () => {
    const shown = dates((await publish("# Future", { id: "da7e0003", publishedAt: Date.now() + 10 * DAY })).html)
    expect(Date.parse(shown.published ?? "")).toBeLessThanOrEqual(Date.now())
  })

  test("times read relative to now", () => {
    const now = Date.UTC(2026, 11, 7, 12)
    expect(relativeTime(now - 10_000, now)).toBe("just now")
    expect(relativeTime(now - 3 * 3_600_000, now)).toBe("3 hours ago")
    expect([10_000, 3 * 3_600_000, 2 * 86_400_000, 40 * 86_400_000].map((ago) => shortTime(now - ago, now))).toEqual([
      "now",
      "3h",
      "2d",
      "1mo",
    ])
    expect(relativeTime(now - DAY, now)).toBe("yesterday")
    expect(relativeTime(now - 14 * DAY, now)).toBe("2 weeks ago")
  })
})
