import type { SignedInUser, UserDetails, UserField } from "../types.ts"

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function isTokenResponse(value: unknown): value is { access_token: string } {
  return isRecord(value) && typeof value["access_token"] === "string"
}

export function isCurrentUser(value: unknown): value is { username: string } {
  return isRecord(value) && typeof value["username"] === "string"
}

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
