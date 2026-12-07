import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import type { Skill } from "@opencode/plugin"

const path = fileURLToPath(new URL("./artifacts/SKILL.md", import.meta.url))
const source = readFileSync(path, "utf8")
// The frontmatter holds name and description, which Skill.Info carries as fields.
const content = source.replace(/^---\n[\s\S]*?\n---\n+/, "")
const description = source.match(/^description: (.*)$/m)?.[1] ?? ""

// The schema brands its ids and paths; these literals are the values the brands describe.
export const artifactsSkill = {
  id: "artifacts",
  name: "artifacts",
  description,
  path,
  content,
} as unknown as Skill.Info
