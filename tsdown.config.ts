import { defineConfig, type UserConfig } from "tsdown"

const config: UserConfig = defineConfig({
  entry: ["src/index.ts"],
  format: "esm",
  platform: "neutral",
  target: "es2023",
  dts: true,
  exports: true,
  failOnWarn: true,
  publint: { strict: true },
  attw: { profile: "esm-only", level: "error" },
})

export default config
