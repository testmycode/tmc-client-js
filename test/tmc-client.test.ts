import { afterEach, describe, expect, test, vi } from "vitest"

import {
  InvalidCredentialsError,
  TmcClient,
  type TmcClientOptions,
  TmcError,
  TmcHttpError,
  TmcNetworkError,
  TmcResponseError,
  TmcTimeoutError,
} from "../src/index.ts"
import { currentUserRoute, fakeTmc, json, type Route, settle, tokenRoute } from "./fake-tmc.ts"
import { MemoryStorage } from "./memory-storage.ts"

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const userDetails = {
  id: 1,
  username: "student",
  email: "student@example.com",
  user_field: {
    first_name: "Stu",
    last_name: "Dent",
    html1: "",
    organizational_id: "",
    course_announcements: false,
  },
  extra_fields: { grade: 7 },
  administrator: false,
}

function client(
  routes: Record<string, Route>,
  options: Partial<TmcClientOptions> = {},
): { client: TmcClient; tmc: ReturnType<typeof fakeTmc>; storage: MemoryStorage } {
  const tmc = fakeTmc(routes)
  const storage = new MemoryStorage()
  return {
    client: new TmcClient({
      clientId: "id",
      clientSecret: "secret",
      fetch: tmc.fetch,
      storage,
      ...options,
    }),
    tmc,
    storage,
  }
}

const detailsRoute: Route = async (request) =>
  request.authorization === "Bearer token"
    ? await json(userDetails)
    : await json({ errors: ["Authentication required"] }, 401)

function fail(): never {
  throw new DOMException("quota exceeded", "QuotaExceededError")
}

async function rejectionOf(promise: Promise<unknown>): Promise<unknown> {
  return await promise.then(
    () => {
      throw new Error("Expected a rejection")
    },
    (error: unknown) => error,
  )
}

describe("signIn", () => {
  test("exchanges the password for a token and stores the user", async () => {
    const { client: tmcClient, tmc } = client({ "POST /oauth/token": tokenRoute("fresh") })

    const user = await tmcClient.signIn({ username: "student", password: "p&ss word" })

    expect(user).toEqual({ username: "student", accessToken: "fresh" })
    expect(tmcClient.getSignedInUser()).toEqual(user)
    expect(tmc.requests).toEqual([
      {
        method: "POST",
        path: "/oauth/token",
        authorization: null,
        contentType: "application/x-www-form-urlencoded",
        body: "client_id=id&client_secret=secret&username=student&password=p%26ss+word&grant_type=password",
      },
    ])
  })

  test("resolves an email to the username with the fresh token", async () => {
    const { client: tmcClient, tmc } = client({
      "POST /oauth/token": tokenRoute("fresh"),
      "GET /api/v8/users/current": currentUserRoute("fresh", "student"),
    })

    const user = await tmcClient.signIn({ username: "student@example.com", password: "pw" })

    expect(user).toEqual({ username: "student", accessToken: "fresh" })
    expect(tmc.requests.map((request) => request.authorization)).toEqual([null, "Bearer fresh"])
  })

  test("sends the fresh token, not a stale stored one", async () => {
    const {
      client: tmcClient,
      tmc,
      storage,
    } = client({
      "POST /oauth/token": tokenRoute("fresh"),
      "GET /api/v8/users/current": currentUserRoute("fresh", "student"),
    })
    storage.setItem("tmc.user", JSON.stringify({ username: "old", accessToken: "stale" }))

    const user = await tmcClient.signIn({ username: "student@example.com", password: "pw" })

    expect(user.accessToken).toBe("fresh")
    expect(tmc.requests.map((request) => request.authorization)).toEqual([null, "Bearer fresh"])
  })

  test("rejects instead of hanging when TMC refuses the token", async () => {
    vi.useFakeTimers()
    const { client: tmcClient, storage } = client({
      "POST /oauth/token": tokenRoute("fresh"),
      "GET /api/v8/users/current": currentUserRoute("other", "student"),
    })
    storage.setItem("tmc.user", JSON.stringify({ username: "old", accessToken: "stale" }))

    const outcome = await settle(
      tmcClient.signIn({ username: "student@example.com", password: "pw" }),
      async (ms) => await vi.advanceTimersByTimeAsync(ms),
    )

    expect(outcome).toHaveProperty("reason", expect.any(TmcHttpError))
    expect(outcome).toHaveProperty("reason.status", 401)
    expect(storage.getItem("tmc.user")).toBe(
      JSON.stringify({ username: "old", accessToken: "stale" }),
    )
  })

  test("skips users/current for a plain username", async () => {
    const { client: tmcClient, tmc } = client({ "POST /oauth/token": tokenRoute("fresh") })

    await tmcClient.signIn({ username: "student", password: "pw" })

    expect(tmc.requests.map((request) => request.path)).toEqual(["/oauth/token"])
  })

  test("uses the global fetch and a custom base URL", async () => {
    const tmc = fakeTmc({ "POST /tmc/oauth/token": tokenRoute("fresh") })
    vi.stubGlobal("fetch", tmc.fetch)

    await new TmcClient({
      clientId: "id",
      clientSecret: "secret",
      baseUrl: "https://example.com/tmc/",
      storage: null,
    }).signIn({ username: "student", password: "pw" })

    expect(tmc.requests.map((request) => request.path)).toEqual(["/tmc/oauth/token"])
  })
})

describe("errors", () => {
  test("invalid_grant is InvalidCredentialsError", async () => {
    const { client: tmcClient, storage } = client({
      "POST /oauth/token": async () =>
        await json({ error: "invalid_grant", error_description: "Wrong password" }, 400),
    })

    const error = await rejectionOf(tmcClient.signIn({ username: "student", password: "wrong" }))

    expect(error).toBeInstanceOf(InvalidCredentialsError)
    expect(error).toBeInstanceOf(TmcHttpError)
    expect(error).toBeInstanceOf(TmcError)
    expect(error).toMatchObject({
      name: "InvalidCredentialsError",
      status: 400,
      oauthError: "invalid_grant",
      oauthErrorDescription: "Wrong password",
    })
    expect(storage.length).toBe(0)
  })

  test("invalid_client is a plain TmcHttpError", async () => {
    const { client: tmcClient } = client({
      "POST /oauth/token": async () => await json({ error: "invalid_client" }, 401),
    })

    const error = await rejectionOf(tmcClient.signIn({ username: "student", password: "pw" }))

    expect(error).toBeInstanceOf(TmcHttpError)
    expect(error).not.toBeInstanceOf(InvalidCredentialsError)
    expect(error).toMatchObject({ status: 401, oauthError: "invalid_client" })
  })

  test("an HTML error page is a TmcHttpError without OAuth fields", async () => {
    const { client: tmcClient } = client({
      "POST /oauth/token": () =>
        Promise.resolve(new Response("<html>Bad Gateway</html>", { status: 502 })),
    })

    const error = await rejectionOf(tmcClient.signIn({ username: "student", password: "pw" }))

    expect(error).toBeInstanceOf(TmcHttpError)
    expect(error).toMatchObject({ status: 502, oauthError: undefined })
  })

  test("a failed fetch is TmcNetworkError", async () => {
    const cause = new TypeError("fetch failed")
    const { client: tmcClient } = client({ "POST /oauth/token": () => Promise.reject(cause) })

    const error = await rejectionOf(tmcClient.signIn({ username: "student", password: "pw" }))

    expect(error).toBeInstanceOf(TmcNetworkError)
    expect(error).toMatchObject({ cause })
  })

  test("a slow response is TmcTimeoutError", async () => {
    const { client: tmcClient } = client(
      {
        "POST /oauth/token": async (_request, signal) =>
          await new Promise((_resolve, reject) => {
            signal?.addEventListener("abort", () => {
              reject(new DOMException("aborted", "AbortError"))
            })
          }),
      },
      { timeoutMs: 10 },
    )

    const error = await rejectionOf(tmcClient.signIn({ username: "student", password: "pw" }))

    expect(error).toBeInstanceOf(TmcTimeoutError)
    expect(error).toMatchObject({ timeoutMs: 10 })
  })

  test("a body that is not JSON is TmcResponseError", async () => {
    const { client: tmcClient } = client({
      "POST /oauth/token": () => Promise.resolve(new Response("{not json", { status: 200 })),
    })

    const error = await rejectionOf(tmcClient.signIn({ username: "student", password: "pw" }))

    expect(error).toBeInstanceOf(TmcResponseError)
    expect(error).toHaveProperty("cause", expect.any(SyntaxError))
  })

  test("a token response without access_token is TmcResponseError", async () => {
    const { client: tmcClient } = client({ "POST /oauth/token": async () => await json({}) })

    await expect(tmcClient.signIn({ username: "student", password: "pw" })).rejects.toThrow(
      TmcResponseError,
    )
  })

  test("aborting rejects with the signal's reason", async () => {
    const controller = new AbortController()
    const reason = new Error("navigated away")
    const { client: tmcClient } = client({
      "POST /oauth/token": async (_request, signal) =>
        await new Promise((_resolve, reject) => {
          signal?.addEventListener("abort", () => {
            reject(new DOMException("aborted", "AbortError"))
          })
          controller.abort(reason)
        }),
    })

    const error = await rejectionOf(
      tmcClient.signIn({ username: "student", password: "pw" }, { signal: controller.signal }),
    )

    expect(error).toBe(reason)
  })
})

describe("storage", () => {
  test("signOut forgets the signed-in user", async () => {
    const { client: tmcClient } = client({ "POST /oauth/token": tokenRoute("fresh") })
    await tmcClient.signIn({ username: "student", password: "pw" })

    tmcClient.signOut()

    expect(tmcClient.getSignedInUser()).toBeNull()
  })

  test("reads a user stored by 0.0.x", () => {
    const { client: tmcClient, storage } = client({})
    storage.setItem("tmc.user", '{"username":"student","accessToken":"token"}')

    expect(tmcClient.getSignedInUser()).toEqual({ username: "student", accessToken: "token" })
  })

  test("ignores a malformed stored user", () => {
    const { client: tmcClient, storage } = client({})
    storage.setItem("tmc.user", '{"username":"student"')

    expect(tmcClient.getSignedInUser()).toBeNull()
  })

  test("null storage keeps nothing", async () => {
    const { client: tmcClient } = client(
      { "POST /oauth/token": tokenRoute("fresh") },
      { storage: null },
    )

    await expect(tmcClient.signIn({ username: "student", password: "pw" })).resolves.toEqual({
      username: "student",
      accessToken: "fresh",
    })
    expect(tmcClient.getSignedInUser()).toBeNull()
  })

  test("a throwing storage doesn't fail the sign-in", async () => {
    const storage = new MemoryStorage()
    storage.setItem = fail
    storage.getItem = fail
    storage.removeItem = fail
    const { client: tmcClient } = client({ "POST /oauth/token": tokenRoute("fresh") }, { storage })

    await expect(tmcClient.signIn({ username: "student", password: "pw" })).resolves.toEqual({
      username: "student",
      accessToken: "fresh",
    })
    expect(tmcClient.getSignedInUser()).toBeNull()
    expect(() => {
      tmcClient.signOut()
    }).not.toThrow()
  })

  test("defaults to localStorage", async () => {
    const localStorage = new MemoryStorage()
    vi.stubGlobal("localStorage", localStorage)
    const tmc = fakeTmc({ "POST /oauth/token": tokenRoute("fresh") })
    const tmcClient = new TmcClient({ clientId: "id", clientSecret: "secret", fetch: tmc.fetch })

    await tmcClient.signIn({ username: "student", password: "pw" })

    expect(localStorage.getItem("tmc.user")).toBe('{"username":"student","accessToken":"fresh"}')
  })
})

describe("getUserDetails", () => {
  test("sends the signed-in user's token", async () => {
    const { client: tmcClient, storage } = client({
      "GET /api/v8/users/current?show_user_fields=true": detailsRoute,
    })
    storage.setItem("tmc.user", JSON.stringify({ username: "student", accessToken: "token" }))

    await expect(tmcClient.getUserDetails()).resolves.toEqual(userDetails)
  })

  test("prefers an explicit token over the stored one", async () => {
    const { client: tmcClient, storage } = client({
      "GET /api/v8/users/current?show_user_fields=true": detailsRoute,
    })
    storage.setItem("tmc.user", JSON.stringify({ username: "student", accessToken: "stale" }))

    await expect(tmcClient.getUserDetails({ accessToken: "token" })).resolves.toEqual(userDetails)
  })

  test("without a token TMC's 401 is a TmcHttpError", async () => {
    const { client: tmcClient, tmc } = client({
      "GET /api/v8/users/current?show_user_fields=true": detailsRoute,
    })

    const error = await rejectionOf(tmcClient.getUserDetails())

    expect(error).toBeInstanceOf(TmcHttpError)
    expect(error).toMatchObject({ status: 401 })
    expect(tmc.requests[0]?.authorization).toBeNull()
  })

  test("a body of the wrong shape is TmcResponseError", async () => {
    const { client: tmcClient } = client({
      "GET /api/v8/users/current?show_user_fields=true": async () =>
        await json({ ...userDetails, user_field: null }),
    })

    await expect(tmcClient.getUserDetails({ accessToken: "token" })).rejects.toThrow(
      TmcResponseError,
    )
  })
})
