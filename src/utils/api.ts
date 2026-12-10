import { getUser } from "./user-store.ts"

export type RequestOptions = Omit<RequestInit, "headers"> & {
  headers?: Record<string, string>
  accessToken?: string
}

export default class Api {
  public readonly oauthSite: string

  public constructor(oAuthSite: string) {
    this.oauthSite = oAuthSite
  }

  public async request(path: string, options: RequestOptions = {}): Promise<Response> {
    let headers = options.headers ?? {}

    const user = getUser()
    // The stored token wins over options.accessToken, which is the stale-token bug kept 1:1 here.
    const token = user?.accessToken ?? options.accessToken
    if (token !== undefined && token !== "") {
      headers = {
        authorization: "Bearer " + token,
        "Content-Type": "application/json",
        ...headers,
      }
    }

    const response = await fetch(
      new Request(this.oauthSite + path, { mode: "cors", ...options, headers }),
    )
    if (!response.ok) {
      // oxlint-disable-next-line typescript/only-throw-error -- 0.0.x rejects with the Response
      throw response
    }
    return response
  }

  public async post(path: string, options: RequestOptions = {}): Promise<Response> {
    return await this.request(path, { ...options, method: "POST" })
  }

  public async get(path: string, options: RequestOptions = {}): Promise<Response> {
    return await this.request(path, { ...options, method: "GET" })
  }
}
