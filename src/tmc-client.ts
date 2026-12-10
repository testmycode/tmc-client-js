import { type Call, requestJson, startCall } from "./internal/http.ts"
import { UserStorage } from "./internal/user-storage.ts"
import { isCurrentUser, isTokenResponse, isUserDetails } from "./internal/validate.ts"
import type {
  CallOptions,
  Credentials,
  SignedInUser,
  TmcClientOptions,
  UserDetails,
  UserDetailsOptions,
} from "./types.ts"

const DEFAULT_BASE_URL = "https://tmc.mooc.fi"
const DEFAULT_TIMEOUT_MS = 15_000

/**
 * Signs users in to TMC with a password and fetches their account details.
 *
 * Network methods reject with a `TmcError` subclass, or with the abort reason when the caller's
 * signal aborts them.
 */
export class TmcClient {
  readonly #clientId: string
  readonly #clientSecret: string
  readonly #baseUrl: string
  readonly #fetch: typeof fetch
  readonly #userStorage: UserStorage
  readonly #timeoutMs: number

  public constructor(options: TmcClientOptions) {
    this.#clientId = options.clientId
    this.#clientSecret = options.clientSecret
    this.#baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/u, "")
    const customFetch = options.fetch
    // Called unbound: browsers throw "Illegal invocation" for fetch called as a method.
    this.#fetch =
      customFetch === undefined
        ? async (input, init) => await fetch(input, init)
        : async (input, init) => await customFetch(input, init)
    this.#userStorage = new UserStorage(options.storage)
    this.#timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  }

  /**
   * Exchanges a username or email and password for an access token, and stores the user.
   *
   * An email is resolved to the account's username with one more request. Rejects with
   * `InvalidCredentialsError` when TMC refuses the password; nothing is stored then.
   */
  public async signIn(credentials: Credentials, options: CallOptions = {}): Promise<SignedInUser> {
    const call = startCall(options.signal, this.#timeoutMs)
    const token = await requestJson(
      this.#fetch,
      `${this.#baseUrl}/oauth/token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: this.#clientId,
          client_secret: this.#clientSecret,
          username: credentials.username,
          password: credentials.password,
          grant_type: "password",
        }),
      },
      call,
      isTokenResponse,
    )
    const username = credentials.username.includes("@")
      ? (await this.#getCurrentUser(token.access_token, call, isCurrentUser)).username
      : credentials.username
    const user = { username, accessToken: token.access_token }
    this.#userStorage.write(user)
    return user
  }

  /**
   * Forgets the stored user. The token stays valid at TMC; revoking it is the caller's job.
   */
  public signOut(): void {
    this.#userStorage.remove()
  }

  /** The user the last {@link signIn} stored, or `null` when there is none. */
  public getSignedInUser(): SignedInUser | null {
    return this.#userStorage.read()
  }

  /**
   * Fetches the account behind `options.accessToken`, or else behind the signed-in user's token.
   *
   * With neither, TMC rejects the request and this throws a `TmcHttpError` with status 401.
   */
  public async getUserDetails(options: UserDetailsOptions = {}): Promise<UserDetails> {
    const accessToken = options.accessToken ?? this.#userStorage.read()?.accessToken
    return await this.#getCurrentUser(
      accessToken,
      startCall(options.signal, this.#timeoutMs),
      isUserDetails,
      "?show_user_fields=true",
    )
  }

  async #getCurrentUser<T>(
    accessToken: string | undefined,
    call: Call,
    isExpected: (body: unknown) => body is T,
    query = "",
  ): Promise<T> {
    return await requestJson(
      this.#fetch,
      `${this.#baseUrl}/api/v8/users/current${query}`,
      {
        method: "GET",
        headers: accessToken === undefined ? {} : { Authorization: `Bearer ${accessToken}` },
      },
      call,
      isExpected,
    )
  }
}
