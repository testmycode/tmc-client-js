import { execFileSync, spawn } from "node:child_process"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"

const projectRoot = path.resolve(import.meta.dirname, "..")
const savedCommitHashesPath = path.join(projectRoot, ".husky/_/saved-hashes")

async function main(): Promise<void> {
  await mkdir(savedCommitHashesPath, { recursive: true })
  await detectChange("pnpm-lock.yaml", "pnpm-lock", async () => {
    console.log("Running pnpm install --frozen-lockfile to install latest dependencies.")
    console.log(`> pnpm install --frozen-lockfile`)
    await runCommandWithVisibleOutput("pnpm", ["install", "--frozen-lockfile"])
  })
}

async function detectChange(
  relativePath: string,
  key: string,
  onChangeDetected: () => Promise<void>,
): Promise<void> {
  const hash = getLatestCommitHash(relativePath)
  const savedHash = await getSavedCommitHash(key)
  if (hash === savedHash) {
    return
  }
  console.log(
    `Detected a change in '${relativePath}'. (Saved hash: '${savedHash ?? "none"}', New hash: '${hash}')`,
  )
  await onChangeDetected()
  await writeFile(path.join(savedCommitHashesPath, key), hash)
}

async function getSavedCommitHash(key: string): Promise<string | null> {
  try {
    return await readFile(path.join(savedCommitHashesPath, key), "utf-8")
  } catch {
    // Not written yet on a fresh clone
    return null
  }
}

async function runCommandWithVisibleOutput(program: string, args: string[]): Promise<void> {
  const code = await new Promise<number | null>((resolve) => {
    spawn(program, args, { cwd: process.cwd(), stdio: "inherit" }).on("close", resolve)
  })
  if (code !== 0) {
    throw new Error(`${program} ${args.join(" ")} exited with code ${code ?? "null"}`)
  }
}

function getLatestCommitHash(relativePath: string): string {
  return execFileSync(
    "git",
    ["log", "-n", "1", "--pretty=format:%H", "--", path.join(projectRoot, relativePath)],
    { encoding: "utf8" },
  ).trim()
}

await main()
