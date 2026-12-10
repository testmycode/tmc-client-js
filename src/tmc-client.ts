import Api from "./utils/api.ts"
import { getUser, removeUser, setUser } from "./utils/user-store.ts"

export interface AuthenticatedUser {
  username: string
  accessToken: string
}

export interface AuthenticateArgs {
  username: string
  password: string
}

export interface UserField {
  first_name: string
  last_name: string
  html1: string
  organizational_id: string
  course_announcements: boolean
}

export type ExtraFields = Record<string, unknown>

export interface AuthenticatedUserDetails {
  id: number
  username: string
  email: string
  user_field: UserField
  extra_fields: ExtraFields
  administrator: boolean
}

export default class TmcClient {
  public readonly clientId: string
  public readonly clientSecret: string
  public readonly api: Api

  public constructor(clientId: string, clientSecret: string, oAuthSite = "https://tmc.mooc.fi") {
    this.clientId = clientId
    this.clientSecret = clientSecret
    this.api = new Api(oAuthSite)
  }

  public async authenticate(args: AuthenticateArgs): Promise<AuthenticatedUser> {
    const { username, password } = args

    // oxlint-disable-next-line no-async-promise-executor, typescript/no-misused-promises, typescript/strict-void-return -- 1:1 port of 0.0.x, which can leave this promise unsettled
    return await new Promise(async (resolve, reject) => {
      const body = [
        "client_id=" + this.clientId,
        "client_secret=" + this.clientSecret,
        "username=" + encodeURIComponent(username),
        "password=" + encodeURIComponent(password),
        "grant_type=password",
      ].join("&")

      try {
        const tokenResponse = await this.api.post("/oauth/token", {
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body,
        })
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- 1:1 port of 0.0.x
        const token = (await tokenResponse.json()) as { access_token: string }
        const user = { username, accessToken: token.access_token }
        if (username.includes("@")) {
          // oxlint-disable-next-line typescript/no-floating-promises -- 1:1 port of 0.0.x
          this.api
            .get("/api/v8/users/current", { accessToken: token.access_token })
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- 1:1 port of 0.0.x
            .then(async (res) => (await res.json()) as { username: string })
            .then((details) => {
              user.username = details.username
              setUser(user)
              resolve(user)
            })
        } else {
          setUser(user)
          resolve(user)
        }
      } catch (error) {
        // oxlint-disable-next-line typescript/prefer-promise-reject-errors -- 1:1 port of 0.0.x
        reject(error)
      }
    })
  }

  public unauthenticate(): this {
    removeUser()
    return this
  }

  public getUser(): AuthenticatedUser | undefined {
    return getUser()
  }

  public async getUserDetails(): Promise<AuthenticatedUserDetails> {
    const res = await this.api.get("/api/v8/users/current?show_user_fields=true")
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- 1:1 port of 0.0.x
    return (await res.json()) as AuthenticatedUserDetails
  }
}
