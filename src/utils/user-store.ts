import store from "store"

import type { AuthenticatedUser } from "../tmc-client.ts"

const USER_KEY = "tmc.user"

export function getUser(): AuthenticatedUser | undefined {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- 1:1 port of 0.0.x
  return store.get(USER_KEY) as AuthenticatedUser | undefined
}

export function setUser(user: AuthenticatedUser): void {
  store.set(USER_KEY, user)
}

export function removeUser(): void {
  store.remove(USER_KEY)
}
