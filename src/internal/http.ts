import {
  InvalidCredentialsError,
  TmcHttpError,
  TmcNetworkError,
  TmcResponseError,
  TmcTimeoutError,
} from "../errors.ts"
import { isRecord } from "./validate.ts"

/** The abort signals of one public call, which may span several requests. */
export interface Call {
  signal: AbortSignal
  callerSignal: AbortSignal | undefined
  timeoutSignal: AbortSignal
  timeoutMs: number
}

/** Starts the call's timeout; pass the result to every request the call makes. */
export function startCall(callerSignal: AbortSignal | undefined, timeoutMs: number): Call {
  const timeoutSignal = AbortSignal.timeout(timeoutMs)
  return {
    signal:
      callerSignal === undefined ? timeoutSignal : AbortSignal.any([callerSignal, timeoutSignal]),
    callerSignal,
    timeoutSignal,
    timeoutMs,
  }
}

/**
 * Sends a request and returns its JSON body once `isExpected` accepts it.
 * Throws a `TmcError` subclass, or the caller's abort reason.
 */
export async function requestJson<T>(
  fetchFn: typeof fetch,
  url: string,
  init: RequestInit,
  call: Call,
  isExpected: (body: unknown) => body is T,
): Promise<T> {
  let response: Response
  let text: string
  try {
    response = await fetchFn(url, { ...init, signal: call.signal })
    text = await response.text()
  } catch (error) {
    call.callerSignal?.throwIfAborted()
    if (call.timeoutSignal.aborted) {
      throw new TmcTimeoutError(call.timeoutMs, { cause: error })
    }
    throw new TmcNetworkError({ cause: error })
  }

  if (!response.ok) {
    throw toHttpError(response.status, text)
  }

  let body: unknown
  try {
    body = JSON.parse(text)
  } catch (error) {
    throw new TmcResponseError(`TMC sent a body that is not JSON (status ${response.status})`, {
      cause: error,
    })
  }
  if (!isExpected(body)) {
    throw new TmcResponseError(`TMC sent an unexpected body (status ${response.status})`)
  }
  return body
}

function toHttpError(status: number, text: string): TmcHttpError {
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    // Proxies answer 5xx with HTML; the status alone has to do.
  }
  const oauthError = isRecord(body) ? stringOrUndefined(body["error"]) : undefined
  const oauthErrorDescription = isRecord(body)
    ? stringOrUndefined(body["error_description"])
    : undefined
  return status === 400 && oauthError === "invalid_grant"
    ? new InvalidCredentialsError(status, oauthError, oauthErrorDescription)
    : new TmcHttpError(status, oauthError, oauthErrorDescription)
}

function stringOrUndefined(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined
}
