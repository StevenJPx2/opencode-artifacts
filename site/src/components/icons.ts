// Icons for the top bar's menu, from Lucide (lucide-static: SVG markup as strings, rendered on the
// server so none of it ships in the page script).
import { BookOpen, FileCode, Monitor, Moon, Presentation, Sun } from "lucide-static"
import type { Mode } from "../render/theme.ts"
import type { ViewName } from "../views.ts"

export const VIEW_ICONS: Record<ViewName, string> = { reading: BookOpen, slides: Presentation, markdown: FileCode }
export const MODE_ICONS: Record<Mode, string> = { auto: Monitor, dark: Moon, light: Sun }
