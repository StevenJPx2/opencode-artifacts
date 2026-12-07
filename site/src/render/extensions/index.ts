import type { Extension } from "../extension.ts"
import { codeBlocks } from "./code.ts"
import { embeds } from "./embeds.ts"
import { localImages } from "./image.ts"
import { mermaid } from "./mermaid.ts"

export const EXTENSIONS: readonly Extension[] = [mermaid, localImages, embeds, codeBlocks]
