import { defineConfig } from "vite-plus"

const GENERATED = ["site/dist/**", "site/.wrangler/**", "site/.astro/**", "site/worker-configuration.d.ts"]

export default defineConfig({
  fmt: {
    semi: false,
    printWidth: 140,
    ignorePatterns: [...GENERATED, "**/*.md"],
  },
  lint: {
    ignorePatterns: GENERATED,
    options: { typeAware: true, typeCheck: true },
  },
  test: {
    include: ["**/*.test.ts"],
    globalSetup: ["site/test/worker-setup.ts"],
    exclude: ["**/node_modules/**", ...GENERATED],
    // Layout tests start headless Chrome.
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
})
