# tmc-client-js

Signs users in to [TMC](https://tmc.mooc.fi) with a password and fetches their account details.
Zero dependencies, ESM only, typed.

Needs a global `fetch` (every current browser, Node.js 22.12 and later) or one passed in as an
option.

## Install

```sh
pnpm add tmc-client-js
```

## Usage

```ts
import { InvalidCredentialsError, TmcClient } from "tmc-client-js"

const tmc = new TmcClient({ clientId: "…", clientSecret: "…" })

try {
  const user = await tmc.signIn({ username: "student@example.com", password })
  // { username: "student", accessToken: "…" }, also stored in localStorage
} catch (error) {
  if (error instanceof InvalidCredentialsError) {
    showMessage("Wrong email or password")
  } else {
    throw error
  }
}

const details = await tmc.getUserDetails()
tmc.getSignedInUser() // { username, accessToken } or null
tmc.signOut()
```

`signIn` accepts a username or an email address; an email is resolved to the account's username.

### Options

| Option         | Default                 | Meaning                                                                    |
| -------------- | ----------------------- | -------------------------------------------------------------------------- |
| `clientId`     | required                | OAuth application id registered at TMC                                     |
| `clientSecret` | required                | OAuth application secret registered at TMC                                 |
| `baseUrl`      | `"https://tmc.mooc.fi"` | TMC server                                                                 |
| `fetch`        | global `fetch`          | For tests, server-side rendering or instrumentation                        |
| `storage`      | `localStorage`          | Where the signed-in user is kept; `null` keeps nothing                     |
| `timeoutMs`    | `15000`                 | Longest a call may take, covering every request it makes (sign-in makes 2) |

`signIn` and `getUserDetails` take an `AbortSignal` as `{ signal }`. `getUserDetails` also takes an
`accessToken`, which it sends instead of the signed-in user's.

The signed-in user is stored as JSON under the `tmc.user` key. When storage is missing or throws
(server-side rendering, Safari private mode, a full quota), the client carries on without it.
`signOut` only forgets the stored user: revoke the token at TMC yourself if it must stop working.

## Errors

Every error the client throws extends `TmcError`.

| Class                     | Thrown when                                                     | Fields                                          |
| ------------------------- | --------------------------------------------------------------- | ----------------------------------------------- |
| `InvalidCredentialsError` | TMC refuses the username or password (`400 invalid_grant`)      | `status`, `oauthError`, `oauthErrorDescription` |
| `TmcHttpError`            | TMC answers with any other error status                         | `status`, `oauthError`, `oauthErrorDescription` |
| `TmcNetworkError`         | The request gets no response: TMC is down, CORS, offline        | `cause`: the `fetch` error                      |
| `TmcTimeoutError`         | The call takes longer than `timeoutMs`                          | `timeoutMs`                                     |
| `TmcResponseError`        | TMC answers 2xx, but the body isn't the JSON the client expects | `cause`: the `SyntaxError` for invalid JSON     |

`oauthError` and `oauthErrorDescription` are `undefined` when TMC's body doesn't carry them, as with
an HTML error page from a proxy. `InvalidCredentialsError` extends `TmcHttpError`, so check it
first. A call aborted through its `signal` rejects with the signal's reason, not with a `TmcError`.

## Migrating from 0.0.x

1.0 is a rewrite. The stored session carries over: 1.0 reads the `tmc.user` value 0.0.x wrote.

| 0.0.x                                        | 1.0                                                                |
| -------------------------------------------- | ------------------------------------------------------------------ |
| `import TmcClient from "tmc-client-js"`      | `import { TmcClient } from "tmc-client-js"`                        |
| `new TmcClient(clientId, clientSecret, url)` | `new TmcClient({ clientId, clientSecret, baseUrl: url })`          |
| `authenticate({ username, password })`       | `signIn({ username, password })`                                   |
| `unauthenticate()`, returning the client     | `signOut()`, returning nothing                                     |
| `getUser()`, `undefined` when signed out     | `getSignedInUser()`, `null` when signed out                        |
| `getUserDetails()`                           | `getUserDetails()`, optionally with `{ accessToken, signal }`      |
| `client.api`                                 | Removed                                                            |
| Rejects with the `Response` or a `TypeError` | Rejects with a `TmcError` subclass; see [Errors](#errors)          |
| `AuthenticatedUser`                          | `SignedInUser`                                                     |
| `AuthenticateArgs`                           | `Credentials`                                                      |
| `AuthenticatedUserDetails`                   | `UserDetails`                                                      |
| `ExtraFields` (`any`)                        | `UserDetails["extra_fields"]` (`Record<string, unknown>`)          |
| UMD build and the `TMCClient` global         | Removed: ESM only. CommonJS can `require()` it on Node.js 22.12+   |
| Bundled `fetch` polyfills                    | Removed: needs a global `fetch`, or pass one as the `fetch` option |

Behavior changes:

- **Sign-in uses the token it just got.** 0.0.x sent the stored token instead, so once that token
  was revoked, every sign-in with an email address hung forever. Clearing `tmc.user` before
  `authenticate` worked around it; drop that workaround.
- **Failed calls reject with error classes.** Code that parsed the rejected `Response` becomes an
  `instanceof` check:

  ```ts
  // 0.0.x
  const body = rejection instanceof Response ? await rejection.json().catch(() => null) : null
  const isInvalidCredentials = body?.error === "invalid_grant"

  // 1.0
  const isInvalidCredentials = error instanceof InvalidCredentialsError
  ```

- **Responses are checked.** A body that doesn't match the documented type rejects with
  `TmcResponseError` instead of reaching your code.
- **Calls time out** after 15 seconds by default; see `timeoutMs`.

## Development

```sh
nix develop          # or direnv with the bundled .envrc; provides node and pnpm
pnpm install
pnpm run check       # format check, lint, typecheck, tests, build
pnpm run smoke-test  # installs the packed tarball into ESM and CommonJS projects
pnpm exec changeset  # describes a change for the next release
```

Changesets merged to `master` open a "Version packages" PR. Merging that PR publishes to npm from
GitHub Actions with trusted publishing.

## License

Licensed under either of [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option.
