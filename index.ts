import { Plugin } from "@opencode/plugin"
import { publishTool } from "./tools/publish.ts"
import { editTool } from "./tools/edit.ts"
import { deleteTool } from "./tools/delete.ts"
import { statusTool } from "./tools/status.ts"
import { artifactsSkill } from "./skills/artifacts.ts"

export default Plugin.define({
  id: "artifacts",
  async setup(ctx) {
    await ctx.tool.transform((editor) => {
      editor.add(publishTool)
      editor.add(editTool)
      editor.add(deleteTool)
      editor.add(statusTool)
    })
    await ctx.skill.transform((editor) => {
      editor.add(artifactsSkill)
    })
  },
})
