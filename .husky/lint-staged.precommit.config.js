// Autofixers only, so a commit is never blocked; the failing gates are `pnpm check` and CI.
export default {
  // bin/oxlint-autofix runs before oxfmt; --no-error-on-unmatched-pattern tolerates a fully
  // oxfmt-ignored fileset.
  "*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}": [
    "./bin/oxlint-autofix",
    "oxfmt --no-error-on-unmatched-pattern",
  ],
  // Negated so JS/TS isn't formatted concurrently with the rule above.
  "!(*.{js,jsx,mjs,cjs,ts,tsx,mts,cts})": "oxfmt --no-error-on-unmatched-pattern",
}
