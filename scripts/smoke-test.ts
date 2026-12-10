// Installs the packed tarball into throwaway ESM and CommonJS projects and runs a sign-in in each
// with the node running this script. Usage: node scripts/smoke-test.ts [package.tgz]
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

const consumerCode = (importLine: string): string => `${importLine}

const fetch = async () => Response.json({ access_token: "token" })
const client = new TmcClient({ clientId: "id", clientSecret: "secret", fetch, storage: null })
client.signIn({ username: "student", password: "pw" }).then((user) => {
  if (user.accessToken !== "token") throw new Error("unexpected user " + JSON.stringify(user))
  if (!(new InvalidCredentialsError(400) instanceof TmcError)) throw new Error("broken error classes")
  console.log("ok")
})
`

const consumers = [
  {
    name: "esm",
    type: "module",
    file: "index.js",
    code: consumerCode(
      'import { InvalidCredentialsError, TmcClient, TmcError } from "tmc-client-js"',
    ),
  },
  {
    name: "cjs",
    type: "commonjs",
    file: "index.js",
    code: consumerCode(
      'const { InvalidCredentialsError, TmcClient, TmcError } = require("tmc-client-js")',
    ),
  },
]

const workDir = mkdtempSync(path.join(tmpdir(), "tmc-client-js-smoke-"))
try {
  const tarball = path.resolve(process.argv[2] ?? pack(workDir))
  for (const consumer of consumers) {
    const projectDir = path.join(workDir, consumer.name)
    const packageDir = path.join(projectDir, "node_modules", "tmc-client-js")
    mkdirSync(packageDir, { recursive: true })
    // The package has no dependencies, so unpacking it is a complete install.
    execFileSync("tar", ["-xzf", tarball, "-C", packageDir, "--strip-components=1"])
    writeFileSync(path.join(projectDir, "package.json"), JSON.stringify({ type: consumer.type }))
    writeFileSync(path.join(projectDir, consumer.file), consumer.code)
    const output = execFileSync(process.execPath, [consumer.file], {
      cwd: projectDir,
      encoding: "utf8",
    }).trim()
    if (output !== "ok") {
      throw new Error(`${consumer.name} consumer printed: ${output}`)
    }
    console.log(`${consumer.name} consumer on node ${process.version}: ok`)
  }
} finally {
  rmSync(workDir, { recursive: true, force: true })
}

function pack(destination: string): string {
  execFileSync("pnpm", ["pack", "--pack-destination", destination], { stdio: "inherit" })
  const tarball = readdirSync(destination).find((file) => file.endsWith(".tgz"))
  if (tarball === undefined) {
    throw new Error("pnpm pack produced no tarball")
  }
  return path.join(destination, tarball)
}
