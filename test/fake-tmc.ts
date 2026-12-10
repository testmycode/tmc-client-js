/** A request the fake TMC server received. */
export interface ReceivedRequest {
  method: string
  path: string
  authorization: string | null
  contentType: string | null
  body: string
}

/** Answers one request; rejects to simulate a failed `fetch`. */
export type Route = (request: ReceivedRequest, signal: AbortSignal | null) => Promise<Response>

/** A `fetch` that routes by `METHOD /path` (query string included) and records every request. */
export interface FakeTmc {
  fetch: typeof fetch
  requests: ReceivedRequest[]
}

export function fakeTmc(routes: Record<string, Route>): FakeTmc {
  const requests: ReceivedRequest[] = []
  const fakeFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init)
    const url = new URL(request.url)
    const received: ReceivedRequest = {
      method: request.method,
      path: url.pathname + url.search,
      authorization: request.headers.get("authorization"),
      contentType: request.headers.get("content-type"),
      body: await request.text(),
    }
    requests.push(received)
    const route = routes[`${received.method} ${received.path}`]
    if (route === undefined) {
      return new Response("not found", { status: 404 })
    }
    return await route(received, init?.signal ?? request.signal)
  }
  return { fetch: fakeFetch, requests }
}

/** A JSON response, as a {@link Route} returns it. */
export function json(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(Response.json(body, { status }))
}

/** The OAuth token route, answering every password grant with `accessToken`. */
export function tokenRoute(accessToken: string): Route {
  return async () =>
    await json({ access_token: accessToken, token_type: "bearer", scope: "public" })
}

/** The `users/current` route, accepting only `accessToken` and answering with `username`. */
export function currentUserRoute(accessToken: string, username: string): Route {
  return async (request) =>
    request.authorization === `Bearer ${accessToken}`
      ? await json({ id: 1, username, email: `${username}@example.com`, administrator: false })
      : await json({ errors: ["Authentication required"] }, 401)
}

const PENDING = Symbol("pending")

/**
 * Settles `promise` or gives up after `waitMs` of fake time; requires `vi.useFakeTimers()`.
 * Resolves to "pending" instead of hanging the test when `promise` never settles.
 */
export async function settle<T>(
  promise: Promise<T>,
  advanceTimersByTime: (ms: number) => Promise<unknown>,
  waitMs = 60_000,
): Promise<PromiseSettledResult<T> | "pending"> {
  const outcome = Promise.allSettled([promise]).then(([result]) => result)
  const timeout = new Promise<typeof PENDING>((resolve) => {
    setTimeout(() => {
      resolve(PENDING)
    }, waitMs)
  })
  const race = Promise.race([outcome, timeout])
  await advanceTimersByTime(waitMs)
  const result = await race
  return result === PENDING || result === undefined ? "pending" : result
}
