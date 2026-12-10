/** Configuration for a {@link TmcClient}. */
export interface TmcClientOptions {
  /** OAuth application id registered at TMC. */
  clientId: string
  /** OAuth application secret registered at TMC. */
  clientSecret: string
  /** TMC server to talk to; defaults to `https://tmc.mooc.fi`. */
  baseUrl?: string
  /** Replaces the global `fetch`, e.g. in tests or for instrumentation. */
  fetch?: typeof fetch
  /**
   * Where the signed-in user is kept; defaults to `localStorage` when there is one. `null` keeps
   * nothing, so {@link TmcClient.getSignedInUser} always returns `null`.
   */
  storage?: Storage | null
  /** Longest a call may take, covering every request it makes; defaults to 15 000. */
  timeoutMs?: number
}

/** Per-call options accepted by every network method of {@link TmcClient}. */
export interface CallOptions {
  /** Aborts the call; it then rejects with `signal.reason`, not with a `TmcError`. */
  signal?: AbortSignal
}

/** Options for {@link TmcClient.getUserDetails}. */
export interface UserDetailsOptions extends CallOptions {
  /** Token to send instead of the signed-in user's. */
  accessToken?: string
}

/** What {@link TmcClient.signIn} needs. */
export interface Credentials {
  /** TMC username, or the email address of the account. */
  username: string
  password: string
}

/** The user {@link TmcClient.signIn} signed in, as stored under the `tmc.user` key. */
export interface SignedInUser {
  /** TMC username, also when the user signed in with an email address. */
  username: string
  /** OAuth bearer token for TMC's API. */
  accessToken: string
}

/** Profile fields of {@link UserDetails}. */
export interface UserField {
  first_name: string
  last_name: string
  html1: string
  organizational_id: string
  course_announcements: boolean
}

/** A TMC account, as {@link TmcClient.getUserDetails} returns it. */
export interface UserDetails {
  id: number
  username: string
  email: string
  user_field: UserField
  /** Course-specific fields; their keys and values depend on the courses. */
  extra_fields: Record<string, unknown>
  administrator: boolean
}
