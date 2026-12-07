import { defineConfig } from "vite-plus"

export default defineConfig({
  fmt: {
    semi: false,
    printWidth: 140,
    ignorePatterns: ["worker/.cloudflare/**", "**/*.md"],
  },
  lint: {
    ignorePatterns: ["worker/.cloudflare/**"],
    options: { typeAware: true, typeCheck: true },
  },
  test: {
    include: ["**/*.test.ts"],
    exclude: ["**/node_modules/**", "worker/**"],
    // Layout tests start headless Chrome and build many pages.
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
})
