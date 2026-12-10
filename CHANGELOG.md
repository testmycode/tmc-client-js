# tmc-client-js

## 1.0.0

### Major Changes

- 7e3dc93: Rewrite in TypeScript as a dependency-free ESM package with a new API: `TmcClient` takes an options object, `authenticate`/`unauthenticate`/`getUser` become `signIn`/`signOut`/`getSignedInUser`, and failures reject with `TmcError` subclasses. Sign-in now sends the token it just got, so it no longer hangs after a stored token is revoked. See "Migrating from 0.0.x" in the README.
