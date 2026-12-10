import type { SignedInUser, UserDetails, UserField } from "../types.ts"

/** A JSON object, not an array or `null`. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/** TMC's OAuth token response; only the token is used. */
export function isTokenResponse(value: unknown): value is { access_token: string } {
  return isRecord(value) && typeof value["access_token"] === "string"
}

/** `users/current` without user fields; only the username is used. */
export function isCurrentUser(value: unknown): value is { username: string } {
  return isRecord(value) && typeof value["username"] === "string"
}

/** A stored user, as 0.0.x and 1.x write it. */
export function isSignedInUser(value: unknown): value is SignedInUser {
  return (
    isRecord(value) &&
    typeof value["username"] === "string" &&
    typeof value["accessToken"] === "string"
  )
}

function isUserField(value: unknown): value is UserField {
  return (
    isRecord(value) &&
    typeof value["first_name"] === "string" &&
    typeof value["last_name"] === "string" &&
    typeof value["html1"] === "string" &&
    typeof value["organizational_id"] === "string" &&
    typeof value["course_announcements"] === "boolean"
  )
}

/** `users/current?show_user_fields=true`. */
export function isUserDetails(value: unknown): value is UserDetails {
  return (
    isRecord(value) &&
    typeof value["id"] === "number" &&
    typeof value["username"] === "string" &&
    typeof value["email"] === "string" &&
    isUserField(value["user_field"]) &&
    isRecord(value["extra_fields"]) &&
    typeof value["administrator"] === "boolean"
  )
}
