/** Base class of every error `TmcClient` throws, so one `instanceof` check catches them all. */
export class TmcError extends Error {
  public constructor(message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = new.target.name
  }
}

/**
 * TMC answered with an error status.
 *
 * `oauthError` and `oauthErrorDescription` carry the OAuth `error` and `error_description` from
 * the body, when TMC sent them. See {@link InvalidCredentialsError} for a refused password.
 */
export class TmcHttpError extends TmcError {
  public readonly status: number
  public readonly oauthError: string | undefined
  public readonly oauthErrorDescription: string | undefined

  public constructor(
    status: number,
    oauthError?: string,
    oauthErrorDescription?: string,
    options?: ErrorOptions,
  ) {
    super(
      `TMC responded with status ${status}${oauthError === undefined ? "" : `: ${oauthError}`}`,
      options,
    )
    this.status = status
    this.oauthError = oauthError
    this.oauthErrorDescription = oauthErrorDescription
  }
}

/** TMC refused the username or password (`400 invalid_grant`). */
export class InvalidCredentialsError extends TmcHttpError {}

/** The request never got a response: TMC is unreachable, or the browser blocked it. */
export class TmcNetworkError extends TmcError {
  public constructor(options?: ErrorOptions) {
    super("Could not reach TMC", options)
  }
}

/** The call took longer than the client's `timeoutMs`. */
export class TmcTimeoutError extends TmcError {
  public readonly timeoutMs: number

  public constructor(timeoutMs: number, options?: ErrorOptions) {
    super(`TMC did not respond within ${timeoutMs} ms`, options)
    this.timeoutMs = timeoutMs
  }
}

/** TMC answered with a success status, but the body is not the JSON this client expects. */
export class TmcResponseError extends TmcError {}
