import { defineConfig, type ViteUserConfig } from "vitest/config"

const config: ViteUserConfig = defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    typecheck: { include: ["test/**/*.test-d.ts"] },
    // 0.0.x leaves the users/current rejection unhandled; that test expects it.
    onUnhandledError: (error) =>
      !(
        "VITEST_TEST_NAME" in error &&
        error["VITEST_TEST_NAME"] === "settles when TMC rejects the stale token"
      ),
  },
})

export default config
