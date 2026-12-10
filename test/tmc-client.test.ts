import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"

import type TmcClientType from "../src/index.ts"
import { currentUserRoute, fakeTmc, json, settle, tokenRoute } from "./fake-tmc.ts"
import { MemoryStorage } from "./memory-storage.ts"

const storage = new MemoryStorage()
let TmcClient: typeof TmcClientType

beforeAll(async () => {
  // `store` picks its backend when imported, so localStorage must exist first.
  vi.stubGlobal("localStorage", storage)
  ;({ default: TmcClient } = await import("../src/index.ts"))
})

beforeEach(() => {
  storage.clear()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.stubGlobal("localStorage", storage)
})

function storedUser(): unknown {
  const value = storage.getItem("tmc.user")
  return value === null ? null : JSON.parse(value)
}

describe("authenticate", () => {
  test("exchanges the password for a token and stores it", async () => {
    const tmc = fakeTmc({ "POST /oauth/token": tokenRoute("fresh") })
    vi.stubGlobal("fetch", tmc.fetch)

    const user = await new TmcClient("id", "secret").authenticate({
      username: "student",
      password: "p&ss word",
    })

    expect(user).toEqual({ username: "student", accessToken: "fresh" })
    expect(storedUser()).toEqual(user)
    expect(tmc.requests).toEqual([
      {
        method: "POST",
        path: "/oauth/token",
        authorization: null,
        contentType: "application/x-www-form-urlencoded",
        body: "client_id=id&client_secret=secret&username=student&password=p%26ss%20word&grant_type=password",
      },
    ])
  })

  test("resolves an email to the username", async () => {
    const tmc = fakeTmc({
      "POST /oauth/token": tokenRoute("fresh"),
      "GET /api/v8/users/current": currentUserRoute("fresh", "student"),
    })
    vi.stubGlobal("fetch", tmc.fetch)

    const user = await new TmcClient("id", "secret").authenticate({
      username: "student@example.com",
      password: "pw",
    })

    expect(user).toEqual({ username: "student", accessToken: "fresh" })
    expect(storedUser()).toEqual(user)
  })

  test("sends the stored token instead of the fresh one", async () => {
    storage.setItem("tmc.user", JSON.stringify({ username: "old", accessToken: "stale" }))
    const tmc = fakeTmc({
      "POST /oauth/token": tokenRoute("fresh"),
      "GET /api/v8/users/current": currentUserRoute("stale", "student"),
    })
    vi.stubGlobal("fetch", tmc.fetch)

    await new TmcClient("id", "secret").authenticate({
      username: "student@example.com",
      password: "pw",
    })

    expect(tmc.requests.map((request) => request.authorization)).toEqual([
      "Bearer stale",
      "Bearer stale",
    ])
  })

  test.fails("settles when TMC rejects the stale token", async () => {
    vi.useFakeTimers()
    storage.setItem("tmc.user", JSON.stringify({ username: "old", accessToken: "stale" }))
    vi.stubGlobal(
      "fetch",
      fakeTmc({
        "POST /oauth/token": tokenRoute("fresh"),
        "GET /api/v8/users/current": currentUserRoute("fresh", "student"),
      }).fetch,
    )

    const outcome = await settle(
      new TmcClient("id", "secret").authenticate({
        username: "student@example.com",
        password: "pw",
      }),
      async (ms) => await vi.advanceTimersByTimeAsync(ms),
    )

    expect(outcome).not.toBe("pending")
  })

  test("rejects with the TMC Response on an error status", async () => {
    vi.stubGlobal(
      "fetch",
      fakeTmc({
        "POST /oauth/token": async () =>
          await json({ error: "invalid_grant", error_description: "bad password" }, 400),
      }).fetch,
    )

    const rejection: unknown = await new TmcClient("id", "secret")
      .authenticate({ username: "student", password: "wrong" })
      .catch((error: unknown) => error)

    expect(rejection).toBeInstanceOf(Response)
    expect(rejection).toMatchObject({ status: 400 })
    expect(storedUser()).toBeNull()
  })

  test("rejects with the fetch error when TMC is unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      fakeTmc({
        "POST /oauth/token": () => Promise.reject(new TypeError("fetch failed")),
      }).fetch,
    )

    await expect(
      new TmcClient("id", "secret").authenticate({ username: "student", password: "pw" }),
    ).rejects.toThrow(TypeError)
  })
})

describe("stored user", () => {
  test("getUser reads it and unauthenticate removes it", () => {
    const user = { username: "student", accessToken: "token" }
    storage.setItem("tmc.user", JSON.stringify(user))
    const client = new TmcClient("id", "secret")

    expect(client.getUser()).toEqual(user)
    expect(client.unauthenticate()).toBe(client)
    expect(client.getUser()).toBeUndefined()
    expect(storedUser()).toBeNull()
  })

  test("getUserDetails sends the stored token", async () => {
    storage.setItem("tmc.user", JSON.stringify({ username: "student", accessToken: "token" }))
    const tmc = fakeTmc({
      "GET /api/v8/users/current?show_user_fields=true": currentUserRoute("token", "student"),
    })
    vi.stubGlobal("fetch", tmc.fetch)

    await expect(new TmcClient("id", "secret").getUserDetails()).resolves.toMatchObject({
      username: "student",
    })
  })
})

test("defaults to the tmc.mooc.fi site", () => {
  expect(new TmcClient("id", "secret").api.oauthSite).toBe("https://tmc.mooc.fi")
})
