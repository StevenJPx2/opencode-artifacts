import type { Extension } from "../extension.ts"
import { charts } from "./chart.ts"
import { codeBlocks } from "./code.ts"
import { localImages } from "./image.ts"
import { mermaid } from "./mermaid.ts"

export const EXTENSIONS: readonly Extension[] = [mermaid, charts, localImages, codeBlocks]
