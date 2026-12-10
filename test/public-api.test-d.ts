import { describe, expectTypeOf, test } from "vitest"

import type * as publicApi from "../src/index.ts"
import type {
  InvalidCredentialsError,
  SignedInUser,
  TmcClient,
  TmcError,
  TmcHttpError,
  UserDetails,
} from "../src/index.ts"

describe("public API", () => {
  test("exports exactly the documented values", () => {
    expectTypeOf<keyof typeof publicApi>().toEqualTypeOf<
      | "InvalidCredentialsError"
      | "TmcClient"
      | "TmcError"
      | "TmcHttpError"
      | "TmcNetworkError"
      | "TmcResponseError"
      | "TmcTimeoutError"
    >()
  })

  test("leaks no any", () => {
    expectTypeOf<TmcClient["signIn"]>().returns.resolves.toEqualTypeOf<SignedInUser>()
    expectTypeOf<TmcClient["getUserDetails"]>().returns.resolves.toEqualTypeOf<UserDetails>()
    expectTypeOf<TmcClient["getSignedInUser"]>().returns.toEqualTypeOf<SignedInUser | null>()
    expectTypeOf<UserDetails["extra_fields"]>().toEqualTypeOf<Record<string, unknown>>()
    expectTypeOf<UserDetails[keyof UserDetails]>().not.toBeAny()
    expectTypeOf<UserDetails["user_field"][keyof UserDetails["user_field"]]>().not.toBeAny()
  })

  test("errors narrow with instanceof", () => {
    expectTypeOf<InvalidCredentialsError>().toExtend<TmcHttpError>()
    expectTypeOf<TmcHttpError>().toExtend<TmcError>()
    expectTypeOf<TmcError>().toExtend<Error>()
    expectTypeOf<TmcHttpError["status"]>().toEqualTypeOf<number>()
    expectTypeOf<TmcHttpError["oauthError"]>().toEqualTypeOf<string | undefined>()
  })
})
