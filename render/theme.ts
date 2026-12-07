import { FAMILIES } from "./palettes.ts"

export type Family = keyof typeof FAMILIES
export type Mode = "auto" | "dark" | "light"
// "gruvbox" starts in the family's default mode; "gruvbox-light" pins one scheme.
export type ThemeName = Family | `${Family}-dark` | `${Family}-light`
export type ResolvedTheme = { family: Family; mode: Mode }

export const FAMILY_NAMES = Object.keys(FAMILIES) as Family[]
export const DEFAULT_THEME: ThemeName = "gruvbox"

export function familyModes(family: Family): Mode[] {
  const modes: readonly Mode[] = FAMILIES[family].modes
  return modes.length > 1 ? ["auto", ...modes] : [...modes]
}

export const THEME_NAMES: ThemeName[] = FAMILY_NAMES.flatMap((family) => [
  family,
  ...familyModes(family)
    .filter((mode) => mode !== "auto")
    .map((mode) => `${family}-${mode}` as ThemeName),
])

export function isThemeName(value: unknown): value is ThemeName {
  return typeof value === "string" && (THEME_NAMES as string[]).includes(value)
}

export function resolveTheme(name: ThemeName = DEFAULT_THEME): ResolvedTheme {
  const family = FAMILY_NAMES.find((candidate) => name === candidate || name.startsWith(candidate + "-"))
  if (!family) throw new Error("unknown theme " + name)
  const suffix = name.slice(family.length + 1)
  const mode = suffix === "dark" || suffix === "light" ? suffix : familyModes(family)[0]
  return { family, mode: mode ?? "dark" }
}
