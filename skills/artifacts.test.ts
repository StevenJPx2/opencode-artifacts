import { expect, test } from "vite-plus/test"
import { Skill } from "@opencode/plugin"
import { Schema } from "effect"
import { artifactsSkill } from "./artifacts.ts"

test("the artifacts skill is a valid Skill.Info with the guide as content", () => {
  expect(() => Schema.decodeUnknownSync(Skill.Info)(artifactsSkill)).not.toThrow()
  expect(artifactsSkill.description).toContain("artifact_publish")
  expect(artifactsSkill.content.startsWith("# Artifacts")).toBe(true)
})
