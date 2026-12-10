import type { SignedInUser } from "../types.ts"
import { isSignedInUser } from "./validate.ts"

// Same key and JSON shape as 0.0.x (written through the `store` package), so sessions survive.
const USER_KEY = "tmc.user"

/** Keeps the signed-in user, treating a missing or failing storage as empty. */
export class UserStorage {
  readonly #storage: Storage | null | undefined

  /** `undefined` means `localStorage`, looked up on each use since SSR has none. */
  public constructor(storage: Storage | null | undefined) {
    this.#storage = storage
  }

  public read(): SignedInUser | null {
    try {
      const value = this.#resolve()?.getItem(USER_KEY)
      if (value === null || value === undefined) {
        return null
      }
      const user: unknown = JSON.parse(value)
      return isSignedInUser(user)
        ? { username: user.username, accessToken: user.accessToken }
        : null
    } catch {
      return null
    }
  }

  public write(user: SignedInUser): void {
    try {
      this.#resolve()?.setItem(USER_KEY, JSON.stringify(user))
    } catch {
      // Safari private mode and full quotas throw; the sign-in itself still succeeded.
    }
  }

  public remove(): void {
    try {
      this.#resolve()?.removeItem(USER_KEY)
    } catch {
      // Same failures as write; there is nothing left to remove from a storage that can't be used.
    }
  }

  #resolve(): Storage | null | undefined {
    if (this.#storage !== undefined) {
      return this.#storage
    }
    // Typed as always present, but absent in Node and throwing in sandboxed iframes.
    const localStorage: Storage | undefined = globalThis.localStorage
    return localStorage
  }
}
